# Engineering notes

The current architecture map and the invariants that are easy to break. Read the section for the area you are changing. Scope and order live in GitHub issues (epics and their sub-issues); product decisions live in [decisions](decisions.md); investigations live in [solutions](solutions/README.md); how to work lives in the [dev process](../.github/dev-process.md). The product itself is described in the [concept](concept-v0.3.md).

## Layout and ownership

| Area | Owner and boundary |
| --- | --- |
| Workspace | Root `package.json` declares npm workspaces `domain` and `app` with one lockfile. `npm run verify` at the root runs both packages' verify, domain first. |
| Domain | `domain/` (`@verses-and-vinyl/domain`): the song model and every editing rule, in plain TypeScript with Vitest tests in `src/__tests__/`. No React, React Native, Expo or platform APIs (ESLint `no-restricted-imports`); it must run on Hermes. Shipped as TypeScript source (`main: src/index.ts`); Metro and `tsc` read it directly, so there is no build step. |
| App | `app/`: the Expo app (SDK in `app/package.json`). It depends on the domain as `"@verses-and-vinyl/domain": "*"` through the workspace symlink. `App.tsx` wires the library and the editor to the store, with no router; the library rules (autosave, blank-song discard, the list) are in `app/src/library/`. |
| Editor | `app/src/editor/`: `lineEdit.ts` turns the line keys (typing and paste, Enter, Backspace) into domain calls and says where the caret goes, pure and tested; `LineField.tsx` is one wrapping `TextInput` per lyric line that catches the keys; `app/src/screens/EditorScreen.tsx` renders the song and moves focus. How each platform reports the keys: [line editor keys](solutions/ui-patterns/line-editor-keys-in-react-native.md). |
| Local store | `app/src/store/`: `core.ts` is the whole store (write queue, `writeSafe`, launch recovery, quarantine, index, versions, tombstones) over the small synchronous `Fs` port in `fs.ts`, tested against an in-memory fake that can kill between any two calls. `deviceFs.ts` wraps expo-file-system under `Paths.document`; `deviceFs.web.ts` keeps files in memory and localStorage for the e2e build. `index.ts` exports the app's `store`. Parsing, repair and migration of what is on disk live in the domain (`domain/src/stored.ts`). Design: [the store spike](solutions/spikes/local-store-json-files-vs-sqlite.md). |
| Platform adapters (to come) | `app/src/backup/` (cloud storage, Phase 1). Thin wrappers over Expo and cloud APIs; the rules around them (queue, merge, status) are pure and tested. |
| Prototype | `prototype/index.html`: the behaviour reference. Read-only; never imported. |

## The song model

Types are in `domain/src/types.ts` and follow the concept's "Data model" exactly.

- A **song** holds `sections` (a map by id) and an `arrangement` (the play order). Linked repeats are several **occurrences** pointing at one section, so an edit in any copy shows in all.
- A **line** is `{ id, text, chords }`. A **chord anchor** is `{ id, symbol, offset }`, where `offset` is a UTF-16 offset into `text` from `0` to `text.length`. `text.length` is a real place: a chord after the last letter.
- Parked prototype fields (`sound`, `instrumental`, `profileId`) stay optional in the type so prototype data imports cleanly. Version 1 has no UI for them.
- `updatedAt` is stamped by the caller (`touch`) once per committed change, never by an edit function, so edits stay pure and testable. `schemaVersion` is `SCHEMA_VERSION` (1).
- Ids come from an injected `IdFactory` (default `newId`, 12 random base-36 characters). Tests pass a counter.

## Invariants

- **The prototype is the behaviour spec** for editing. Offsets, naming copy ("Verse 2", "Last Chorus", "Chorus (variation)", "Untitled song") and export formats are ports. A change in behaviour is a product decision, recorded in `docs/decisions.md`, not a refactor.
- **Edits are pure.** Every domain function returns new objects and never mutates its input (tested). Unknown ids return the song unchanged or `null`, never throw.
- **Typing re-anchors chords from a text diff** (`retargetChords`): the edit is the longest common prefix and suffix; chords at or after the end of the changed range move with their letter (so typing at a chord's offset pushes it along); chords inside a deleted range stay at the cut. The diff can't tell which of two identical letters was typed ("aa" → "aaa"); the prototype has the same limit, and it only matters for a chord on a repeated letter. If the editor ever needs it exact, pass the caret.
- **One chord per letter.** `placeChord` replaces a chord already on the letter; `nudgeChord` refuses to move onto one; and when a delete or a join lands two chords on one offset, `oneChordPerLetter` keeps the one that moved with a surviving letter. Undo brings the other back. (The prototype silently kept both; see `docs/decisions.md`.)
- **Offsets never split a character.** Offsets snap to code point boundaries, and nudge steps whole code points (`charBoundaries`), so a chord never sits inside an emoji's surrogate pair. Grapheme clusters (an emoji with a skin tone, a letter with a combining accent) are several code points; nudge can stop inside one. Fine for lyrics; revisit if real songs show it.
- **Paste splits on any line break** (`\n`, `\r\n`, `\r`). Each part keeps the chords within it; the first part keeps the line's id; a chord exactly on a break stays at the end of the line before it.
- **Enter at the end of a line** keeps every chord on that line, including one after the last letter; the new line is empty. **Backspace at the start** joins onto the line before, shifting the second line's chords by the first line's length; the first line of a section has nothing to join.
- **The line editor's keys all reach `lineEdit.ts`, whichever way a platform delivers them.** Enter comes from `onSubmitEditing` on iOS and Android (`submitBehavior="submit"`, so no newline is typed) and from `onKeyPress` with `preventDefault` on the web; a single line break that still arrives as typed text (a hardware keyboard, Shift+Enter) is also Enter (`typedBreakAt`); more than one break is a paste. Backspace joins only with the caret at 0 and nothing selected, read before the key changes the text. Focus after an edit stays in the occurrence it was typed in (a linked chorus renders the same lines twice).
- **Deleting an occurrence never deletes content.** It removes the occurrence from the arrangement; the section stays in `sections`, so linked copies keep it and Undo can restore it. Sections no longer played still count when naming new ones, so names don't repeat. Orphan sections are kept, also on save (`docs/decisions.md`).
- **Make Unique** copies the section with new line and chord ids and keeps the occurrence id. A section played once is already unique and is left alone.
- **Exports write repeats out in play order.** Lyrics: `[Name]` labels, trimmed non-blank lines, a blank line between sections, no chords. ChordPro: `{title: …}` then `{start_of_<env>: Name}` … `{end_of_<env>}` per occurrence, chords inline as `[G]`, trailing blank lines dropped, inner blank lines kept. ChordPro environments are verse, chorus and bridge; intro, outro and custom sections are written as verse blocks that keep their names.
- **Versions are snapshots, not diffs**, newest first, the latest 60 per song (`addVersion` returns what fell off, so the store can delete those files; the version just added is always kept, even with an older clock). `contentSignature` decides "same song" and ignores ids, `updatedAt` and `schemaVersion`; a tempo of 0 counts as not set, as in the prototype.
- **No AI, no server, no third-party hosts.** See "Hard lines" in the dev process.
- **Every file the app writes goes through the store's queue and `writeSafe`** (temp file, old file to `.bak`, temp file into place) and is covered by launch recovery, which swaps in any `*.tmp` that is complete JSON and deletes the rest. Recovery checks "complete JSON", not "valid song", so index, settings, versions and newer-schema files recover too. Don't add a write path that skips it.
- **A file that won't parse is moved to `quarantine/`, never deleted**, and a scan carries on past it. A song comes back from its `.bak`, then from its newest version; the replacement is written before the bad file is moved, and a damaged file is never moved onto a good `.bak`. A file from a newer `schemaVersion` is left alone and not listed.
- **`index.json` is a cache.** Save writes the song, then the index; a missing or bad index is rebuilt from `songs/`, and the app calls `rescan()` after launch to cover a kill between the two writes. Tombstones are not in it.
- **The domain validates, the store only reads and writes.** Any shape rule or migration goes in `domain/src/stored.ts` (`MIGRATIONS`, keyed by the version it upgrades from), never in the store.

## Not yet built

Backup and restore (Phase 1, epic #4); the rest of the editor (Chords mode, sections and arrange, the undo stack) and history compare (Phase 2); several devices (Phase 3); print and Google Docs (Phase 4, epic #18). The prototype's undo stack (`commit`, `undo`, `redo`: coalesce consecutive typing in one line, keep 80 steps) and version compare (`buildReview`, `applyChanges`) are the references for Phase 2.
