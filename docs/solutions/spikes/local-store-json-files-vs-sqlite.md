---
title: Local store, one JSON file per song or SQLite (spike #8)
module: app
date: 2026-11-30
problem_type: spike
component: store
severity: high
tags: [store, local-first, expo-file-system, expo-sqlite, crash-safety, performance, index]
---

## Question

How are songs stored on the device: one JSON file per song, mirroring the cloud layout (`songs/<songId>.json`, `versions/<songId>/<versionId>.json`, `settings.json`), or SQLite? And whichever it is, how does a write survive the app being killed, and how does the library list load without parsing every song? (`docs/concept-v0.3.md`, "Open decisions and risks".)

**Answer:** JSON files, plus an `index.json` that caches the library list. Writes go to a temp file that is then swapped in, and a check at launch finishes or discards any half-done swap. The decision is in `docs/decisions.md`; the store is built in #11.

## What was measured

The benchmark is `spikes/local-store/` (throwaway, not a workspace). It generates 200 songs: 8 sections each, the chorus linked 2–3 times, 6 lines per section, 2–3 chords per line, about 9.1 KB of JSON per song. Ten songs have 60 versions each, the rest 0–3. It stores them three ways, using identical code on Node and on a phone (`shared/bench.ts`, written against two small `Fs` and `Sql` interfaces):

- `json-scan`: one file per song; the library list reads and parses every song.
- `json-index`: the same files plus `index.json` (`{id, title, updatedAt}[]`), rewritten on every save; the library list reads only the index.
- `sqlite`: `songs` and `versions` tables, an index on `(songId, at)`, WAL.

### Sandbox numbers (Node 22, Linux x64, 50 samples, ms, p50 / p95)

Only the store's own work is timed; edits and versions are built before the clock starts. SQLite runs with `synchronous = NORMAL` in WAL mode, so neither side fsyncs on a save, and the comparison is like for like.

| store | library | open | save | saveVersion | history (60) |
|---|---|---|---|---|---|
| json-scan | 6.32 / 7.59 | 0.03 / 0.08 | 0.15 / 0.21 | 0.16 / 0.27 | 1.82 / 3.34 |
| json-index | 0.04 / 0.06 | 0.03 / 0.06 | 0.62 / 1.54 | 0.17 / 0.28 | 1.88 / 4.52 |
| sqlite | 0.43 / 0.58 | 0.06 / 0.10 | 0.08 / 0.16 | 0.19 / 0.27 | 0.99 / 2.50 |

We also loaded the library in a fresh process, 10 runs each. The OS cache was still warm, so this is not a true cold start: json-scan 10.4 / 21.6, json-index 0.14 / 0.20, sqlite 0.80 / 1.24. Earlier runs gave the same shape.

SQLite is faster at saving (one write, against two for the song and the index) and at reading history. JSON with an index is faster at loading the library. Every operation the songwriter waits on takes well under a frame either way, so speed doesn't decide this. The only cost that grows with the size of the library is a full scan, and the index removes it. The seed totals are not comparable (one transaction against hundreds of separate files) and only show that a first import is quick.

The sandbox disk and V8 are not a phone. File calls through `expo-file-system` cross the native bridge once per call, so on a phone the JSON options should slow down more than SQLite does. That is why the owner runs the same benchmark on an iPhone and an Android phone (`spikes/local-store/README.md`, "Run on a phone"), and the results are added to that README's table and to #8. **Revisit the decision if, on either phone, the indexed library load p95 is over 100 ms, a save p95 is over 50 ms, or the history p95 is over 150 ms.**

## What the platform gives us (expo-file-system 58.0.15, expo-sqlite 58.0.18)

We read the native sources from the npm tarballs, because GitHub and docs.expo.dev were blocked from the sandbox.

- **Writes are not atomic.** `File.write` / `writeSync` on iOS is `String.write(to:atomically: false)` (`ios/FileSystemFile.swift`). On Android it is a plain `FileOutputStream` (`android/.../FileSystemFile.kt`). If the app is killed mid-write, the file can be left truncated.
- **There is no atomic replace on iOS.** `move(dest, { overwrite: true })` calls `removeItem(dest)` and then `moveItem` (`ios/FileSystemPath.swift`). For a moment no file exists at the destination. Without `overwrite`, the move throws if the destination exists, on both platforms. Android tries `renameTo` first, which is atomic on the same filesystem. No API exposes iOS `replaceItemAt`.
- Neither platform calls fsync. Killing the app does not lose data the OS already holds, but a power cut can. The cloud backup is the second copy for that case.
- `expo-sqlite` gives real transactions, so it is crash-safe by design. It does not switch on WAL; the app has to run `PRAGMA journal_mode = WAL` itself. Copying a live WAL database file can miss committed data, so backing it up needs the backup API, not a file copy.
- Both modules are in Expo Go. `expo-sqlite` on web needs WASM and COOP/COEP headers; `expo-file-system` has no web build, so the store needs a `.web.ts` implementation for the e2e build in either case.
- Sync and async variants exist for both (`textSync`/`writeSync`/`moveSync`, `runSync`/`getAllSync`). The docs give no guidance on which costs more.

## Why JSON files won

1. **Backup is a straight copy.** The cloud layout is files, so each local file uploads as-is, and a restore downloads files into the same paths. With SQLite we would have to export rows to JSON on every save and import them on restore: a second format to keep in step, plus the WAL copy trap.
2. **It is fast enough.** With the index, every operation the songwriter waits on takes a few milliseconds or less in the sandbox. SQLite's wins (save 0.08 vs 0.62 ms, history 1.0 vs 1.9 ms) are real but far below what anyone could notice.
3. **No extra native module.** `expo-file-system` is part of the SDK and the backup needs it anyway. `expo-sqlite` would add a native SQLite build that only the store uses.
4. **The files are easy to inspect and repair.** One bad file loses one song, which can be restored from the backup or from a version. A damaged database risks the whole library.

SQLite would win if the library grew to thousands of songs, if we needed search across lyrics, or if phones show per-file costs far above the thresholds above. None of those apply to version 1.

## The design #11 builds

- **Layout** under `Paths.document`: `songs/<songId>.json`, `versions/<songId>/<versionId>.json`, `settings.json`, `index.json`. A deleted song's file becomes a tombstone (#11 defines its shape).
- **One writer.** Every write goes through a single queue (one promise chain for the whole store), so two saves never overlap on the same `.tmp` file, even once the store uses the async file calls.
- **Safe write** (`writeSafe(path, text)`): write `<path>.tmp`, then `moveSync(<path>, { overwrite: true })`. If the app is killed:
  - during the temp write, the temp file is partial and the old file is untouched;
  - between the remove and the move, only the complete temp file exists.
- **Recovery at launch, before anything is read.** For every `*.tmp` file: if it parses as JSON, it is a complete write and newer than the file it replaces, so swap it in. A truncated write fails to parse and is deleted. The check is "is it complete JSON", not "is it a valid song". That way version, index and settings files recover too, and so does a song written by a newer `schemaVersion`; validation happens when the file is read.
- **A file that won't parse is never deleted.** Without fsync, a power cut can leave a file empty or truncated even after a finished swap. When reading or scanning finds an unparsable song file, the file moves to `quarantine/` and the scan carries on: one bad file must not take down the library list. The song then comes back from its newest version, or from the backup. #11 decides whether to also keep the previous copy as `<path>.bak` until the next good save.
- **The library list** reads `index.json`. The index is a cache, never the source of truth:
  - Save writes the song file first, then the index, both through `writeSafe`.
  - If the index is missing or doesn't parse, it is rebuilt by scanning `songs/` (about 6–10 ms for 200 songs in the sandbox).
  - After launch, a background scan rebuilds the index and replaces the shown list if they differ. That covers a kill between the song write and the index write.
  - Tombstones (deleted songs) are left out of the index.
- **Versions:** history parses the song's version folder (up to 60 small files, about 2 ms in the sandbox). Pruning uses the domain's `addVersion` and deletes the files it drops. Version ids stay random; nothing relies on file names sorting by time. (The benchmark used time-sortable ids only to keep its pruning simple.)
- **Sync file calls** are fine at these sizes. Keep the store API async (`Promise`), so it can move to the async variants without touching callers.

## Prevention / reuse

- Any new file the app writes goes through the write queue and `writeSafe`, and is covered by the launch recovery. A test with a fake file system that "kills" between each step proves it (#11's definition of done).
- Don't rely on `File.move` being atomic on iOS, and don't call `move` onto an existing file without `overwrite: true`.
- If SQLite is ever reconsidered, rerun `spikes/local-store` on phones first; it already contains a SQLite store.
