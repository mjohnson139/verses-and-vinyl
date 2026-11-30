# Decisions

Product decisions the owner has made, with the reason, newest first. Below them, the defaults the work proceeds on until the owner answers the matching item on #3.

## Decided

### 2026-11-29: Version 1 scope (concept v0.3)
From [`concept-v0.3.md`](concept-v0.3.md), after Nava's feedback on the prototype:
- **No AI in version 1.** Songs are written by people. The prototype's AI helper, sound prompts and artist profiles are parked; their fields stay optional in the schema so prototype data imports.
- **Protected automatically.** Every change saves on the device first and backs up to the songwriter's own iCloud Drive or Google Drive within seconds, with nothing to press. Backup is in the very first phase.
- **Several devices, one at a time.** Each device pulls the latest copy on open; editing one song on two devices at once is version 2.
- **Print and Google Docs** in version 1; plain lyrics and ChordPro through the share sheet.
- **No central server.** We never hold anyone's songs.
- **Platform:** Expo (React Native, TypeScript) for iPhone, iPad, Android phones and tablets, as a development build from day one (cloud storage needs native modules). The web build exists for automated tests only.

### 2026-11-30: Songs are stored as one JSON file per song, with a library index
Spike #8 measured three local stores with 200 songs: one JSON file per song (scanning every file for the library list), the same files plus an `index.json` for the library list, and SQLite. In the sandbox every operation a songwriter waits on took a few milliseconds or less in all three (SQLite saves faster, the index loads the library faster). The only cost that grows with the library is scanning every file, and the index removes it. JSON files win because they mirror the cloud layout, so backup and restore copy files as they are. They also need no extra native module, and a damaged file costs one song, not the library. Writes go through one queue, to a temp file that is then swapped in. A check at launch finishes or discards any swap the app was killed in the middle of, and a file that won't parse is quarantined, never deleted. Details and numbers: `docs/solutions/spikes/local-store-json-files-vs-sqlite.md`. Phone numbers are still to come from the owner. We revisit if, on either phone, loading the library with the index takes more than 100 ms, a save more than 50 ms, or opening history more than 150 ms (p95).

### 2026-11-30: One chord per letter, even after a delete or a join
The prototype could end up with two chords on one letter: delete a letter that had a chord and the chord collapses onto the next letter's chord; join a line ending in a chord after its last letter onto a line starting with a chord. It then showed both in Lyrics mode but could select only one in Chords mode. The domain now keeps one: the chord that moved with a surviving letter wins, and Undo brings the other back. Shows in `domain/src/anchors.ts` (`oneChordPerLetter`); owner may override on #3.

## In force by default (open on #3)

Each has a default the work proceeds on. Answer on #3 and the answer moves up into "Decided".

- **App name:** "Verses & Vinyl", the repo name, until one is picked (needed before store listings).
- **Bundle ID / package name:** `app.versesandvinyl`, set in `app/app.json`. It is baked into the iCloud container and the Google OAuth client ids, so it must be final before the developer accounts (#6), and it can't change after the first store build.
- **Licence:** MIT, as in words-and-waffles.
- **iPhone users on Google Drive:** iOS offers both iCloud Drive and Google Drive, iCloud first, so mixed households can share a library.
- **Cloud folder:** the hidden app folder (iCloud container not shown in Files; Google Drive `appDataFolder`), confirmed or changed after #9.
- **Offline edits on two devices:** newest edit wins per song; the other copy is kept as a "From another device" version.
- **Google sign-in for iCloud users:** only at the first Google Docs export, asking for app-created files only (`drive.file`).
- **A minimal library in Phase 1:** a plain song list and plain-text editor (#12), so the Phase 1 gate has songs to back up.
- **Young users:** no data collection, no AI, no accounts of ours; store rules for teen users reviewed before launch.
- **Version 2 live editing:** decided once version 1 is in daily use.
