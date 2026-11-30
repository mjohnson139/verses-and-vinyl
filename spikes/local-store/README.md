# Spike: local store, SQLite or one JSON file per song (issue #8)

Throwaway benchmark. Not app code, not a workspace, not run by `npm run verify`.

## What it measures

200 generated songs (8 sections each, chorus linked 2-3 times, 6 lines per section, 2-3 chords per line; 10 songs hold 60 versions, the rest 0-3), stored three ways. All store code is in `shared/bench.ts`, written against two tiny interfaces (`Fs`, `Sql`), so Node and the phone run identical code.

- `json-scan`: one JSON file per song; the library list reads and parses every song file.
- `json-index`: same, plus `index.json` rewritten on every save; the library list reads only the index.
- `sqlite`: `songs` and `versions` tables, index on `(songId, at)`, WAL.

JSON writes are crash-safe: write `<file>.tmp`, then replace. The two JSON stores are measured separately, each on its own files, so `open`, `saveVersion` and `history` appear under both.

Operations (p50, p95 and the first sample): `seed` (total once), `library` (open fresh, list id/title/updatedAt), `open`, `save`, `saveVersion` (add to a song with 60, prune to 60), `history` (list 60 versions newest first). Node also runs the library load 10 times per store in fresh child processes (the OS cache is still warm, so not truly cold). On the phone, force-quit Expo Go and run again for a colder second run.

## Run in Node

From the repo root (Node 22.5+; `node --experimental-strip-types` cannot resolve the domain's extensionless imports, so use tsx):

```
npx --yes tsx@4.23.15 spikes/local-store/node/run.ts [--iterations 50]
```

Prints the table and writes `node/results.md`. The temp data lives under `os.tmpdir()` and is removed afterwards.

## Run on a phone (owner)

Use Expo Go (SDK 58) on iPhone and on Android. Ask for a release-ish run, since dev mode slows JS:

```
cd spikes/local-store/device
npm install
npx expo start --no-dev --minify
```

Open it in Expo Go, tap **Run benchmark** (20 iterations, takes a minute), then **Share results** and paste the table on issue #8. Header shows platform and OS version; add the phone model when you paste.

## Results

Average song JSON is about 9.1 KB (913 versions in total). Node numbers are in `node/results.md` (Linux x64 sandbox, Node 22; the sandbox disk is not a phone).

| device | store | library p50/p95 | open | save | saveVersion | history |
| --- | --- | --- | --- | --- | --- | --- |
| Node (sandbox) | json-scan | 6.3 / 7.6 | 0.03 / 0.08 | 0.15 / 0.21 | 0.16 / 0.27 | 1.8 / 3.3 |
| Node (sandbox) | json-index | 0.04 / 0.06 | 0.03 / 0.06 | 0.62 / 1.5 | 0.17 / 0.28 | 1.9 / 4.5 |
| Node (sandbox) | sqlite | 0.43 / 0.58 | 0.06 / 0.10 | 0.08 / 0.16 | 0.19 / 0.27 | 1.0 / 2.5 |
| iPhone | json-scan | _owner to fill_ | | | | |
| iPhone | json-index | _owner to fill_ | | | | |
| iPhone | sqlite | _owner to fill_ | | | | |
| Android | json-scan | _owner to fill_ | | | | |
| Android | json-index | _owner to fill_ | | | | |
| Android | sqlite | _owner to fill_ | | | | |

Milliseconds. Library in a fresh process, warm OS cache (Node): json-scan 10.4 / 21.6, json-index 0.14 / 0.20, sqlite 0.80 / 1.24. Only store work is timed; SQLite runs WAL with `synchronous = NORMAL` (no fsync per commit, like the JSON writes).

## Notes

- Version ids sort by time (`v` + zero-padded timestamp), so a folder listing is in order and pruning needs no parsing; the real store needs the same trick or a parse.
- On the phone `replace` is `moveSync(to, { overwrite: true })`: remove, then move. Not atomic on iOS, unlike Node's `rename`.
- Node uses `node:sqlite` (experimental warning is expected); the phone uses `expo-sqlite`'s sync API.
