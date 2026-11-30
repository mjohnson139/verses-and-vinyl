# Engineering notes

The current architecture map and the invariants that are easy to break. Read the section for the area you are changing. Scope and order live in GitHub issues (epics and their sub-issues); product decisions live in [decisions](decisions.md); investigations live in [solutions](solutions/README.md); how to work lives in the [dev process](../.github/dev-process.md). The product itself is described in the [concept](concept-v0.3.md).

## Layout and ownership

| Area | Owner and boundary |
| --- | --- |
| Workspace | Root `package.json` declares npm workspaces `domain` and `app` with one lockfile. `npm run verify` at the root runs both packages' verify, domain first. |
| Domain | `domain/` (`@verses-and-vinyl/domain`): the song model and every editing rule, in plain TypeScript with Vitest tests in `src/__tests__/`. No React, React Native, Expo or platform APIs (ESLint `no-restricted-imports`); it must run on Hermes. Shipped as TypeScript source (`main: src/index.ts`); Metro and `tsc` read it directly, so there is no build step. |
| App | `app/`: the Expo app (SDK in `app/package.json`). It depends on the domain as `"@verses-and-vinyl/domain": "*"` through the workspace symlink. Today it is a placeholder screen that imports the domain so the web export proves the workspace resolves. |
| Platform adapters (to come) | `app/src/store/` (one JSON file per song plus a library index, crash-safe temp-then-swap writes; design in [the store spike](solutions/spikes/local-store-json-files-vs-sqlite.md), Phase 1), `app/src/backup/` (cloud storage, Phase 1). Thin wrappers over Expo and cloud APIs; the rules around them (queue, merge, status) are pure and tested. |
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
- **Deleting an occurrence never deletes content.** It removes the occurrence from the arrangement; the section stays in `sections`, so linked copies keep it and Undo can restore it. Sections no longer played still count when naming new ones, so names don't repeat. Orphan sections are kept for now; garbage-collecting them is a store decision (#11).
- **Make Unique** copies the section with new line and chord ids and keeps the occurrence id. A section played once is already unique and is left alone.
- **Exports write repeats out in play order.** Lyrics: `[Name]` labels, trimmed non-blank lines, a blank line between sections, no chords. ChordPro: `{title: …}` then `{start_of_<env>: Name}` … `{end_of_<env>}` per occurrence, chords inline as `[G]`, trailing blank lines dropped, inner blank lines kept. ChordPro environments are verse, chorus and bridge; intro, outro and custom sections are written as verse blocks that keep their names.
- **Versions are snapshots, not diffs**, newest first, the latest 60 per song (`addVersion` returns what fell off, so the store can delete those files; the version just added is always kept, even with an older clock). `contentSignature` decides "same song" and ignores ids, `updatedAt` and `schemaVersion`; a tempo of 0 counts as not set, as in the prototype.
- **No AI, no server, no third-party hosts.** See "Hard lines" in the dev process.

## Not yet built

Local store, backup and restore (Phase 1, epic #4); the editor UI, undo stack and history compare (Phase 2); several devices (Phase 3); print and Google Docs (Phase 4, epic #18). The prototype's undo stack (`commit`, `undo`, `redo`: coalesce consecutive typing in one line, keep 80 steps) and version compare (`buildReview`, `applyChanges`) are the references for Phase 2.
