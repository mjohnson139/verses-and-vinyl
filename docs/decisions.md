# Decisions

Product decisions the owner has made, with the reason, newest first. Below them, the defaults the work proceeds on until the owner answers the matching item on #3.

## Decided

### 2026-12-05: Saved versions: when they are kept, and how a restore works

- **"Your edits" is kept on its own** when a song opens, when the songwriter leaves it after a change, and before a restore, unless the newest version already has the same words. The prototype kept it only before a restore; the issue's default added opening and leaving (#35), so a session's work can always be compared later. A blank song gets none.
- **"Save version"** in the History sheet keeps the song now, with an optional name ("Saved version" when empty).
- **Compare and restore** follow the prototype's review: each change (title, key, tempo, song order, a section's name, a line edited, added or removed) can be kept or skipped; Restore applies what is kept as one Undo step and notes it as `Restored from “<name>”`. Nothing kept changes nothing. The change-by-change playback animation is left out for now.
- **The latest 60 versions** are kept, named or not, as in the prototype. If named versions get pushed out in real use, we keep named ones first.

### 2026-12-04: The section bar, linked copies and Make unique
Decided by the session in #29, on the issue's defaults; the owner can overrule.
- **A dark bar at the bottom in Lyrics mode** with + Verse, Chorus and + Bridge, as in the prototype. Chorus repeats the song's first chorus as a linked copy ("Chorus repeated. It stays linked."), or adds a chorus when there is none. There is no button for a second, separate chorus: Make unique makes one from a copy. Chords mode keeps its hint in the same place.
- **With the keyboard up, the bar sits just above it**, as the prototype intends. It is part of the page's layout under the song, not laid over it, so the keyboard pushes it up (on iOS the keyboard-avoiding view does it; on Android it relies on the window resizing for the keyboard, which the owner checks on a device; if it doesn't, the editor needs a keyboard behaviour on Android too). It costs about 75 pt of a phone screen while typing; the song scrolls above it. The toasts in Lyrics mode sit just above the bar.
- **While the keyboard is up for a lyric line, the header folds to its top row** (back, Undo, Redo). The title, key and tempo, the save line and the Lyrics/Chords switch come back when the keyboard goes down; typing the title or the tempo doesn't fold it. Owner, 2026-12-04, on an iPhone: "there's not a whole lot of room to work with the keyboard up." The header took about a third of the screen and the song had one line; folding it about doubles the song's room. The prototype never met a keyboard, so this is ours. Tapping Chords closes the keyboard anyway, so hiding the switch costs no extra tap. The header also folds while the chord picker is open (owner, 2026-12-04: "In chord mode too"): with the full header, the picker left about 70 pt of song and the line being chorded sat half under it. The smaller edit sheet leaves room, so it doesn't fold the header.
- **A "Hide keyboard" key at the right end of the section bar while the keyboard is up** (a down chevron). Owner, 2026-12-05: "we don't really have a great way of dismissing the keyboard other than tapping off of it." It sits just above the keyboard, under the thumb, where the concept wants one-handed actions; a Done button in the header's top row would be out of reach. Enter makes a new line, so the return key can't put the keyboard away. The three section buttons give it room.
- **Linked copies:** a section played more than once has a dashed card and a "Linked ×2" button. The button opens "Edits here change all 2 copies of this chorus." with Make unique, which gives that copy its own section: "Chorus (variation)", or "Last Chorus" for the last copy ("Unique now. Edits here stay here.").
- Each add, repeat and Make unique is one Undo step. Moving and deleting parts (the prototype's "⋯" button) is #30.

### 2026-12-03: Undo and Redo: the prototype's stack, for as long as the song is open
Decided by the session in #28, on the issue's defaults; the owner can overrule.
- **Undo and Redo in the editor header**, faded when there is nothing to undo or redo, as in the prototype. They take back and redo any change to the song, and keep the last 80 steps.
- **What counts as one step** (the prototype's `lastKey`): a run of typing in one lyric line, a run of typing in the title, a run of tempo keys, a run of key changes in Details, and a run of nudges of one chord each undo in one go. Enter, joining two lines, a paste of several lines, and placing, swapping or removing a chord are steps of their own. Any other change, or an Undo, ends a run. Key changes join like the prototype's key menu did: try three keys and one Undo goes back to the key before.
- **The stack ends when the song is closed**, as the prototype's `resetEditor` does. An Undo is saved like any edit. Saved versions that last across sessions are #35.
- **The "Chord removed" toast keeps its own Undo** (#34), and the header Undo also brings the chord back. Undo or Redo in the header closes the toast, the picker and the edit sheet, as the prototype's `setSong` closes the picker and sheet.

### 2026-12-02: Bring songs back in: from the menu and from other apps' share sheet
Decided by the session in #49, on the issue's defaults; the owner can overrule.
- **"Bring songs back in"** sits in the library menu under "Back up my songs" and opens the system file picker for a backup zip or one or more song `.json` files (also songs saved from the prototype, which have no id: they get a new one, and are skipped when a song with the same words is already here).
- **Send to the app from Files, Mail or Drive** (the owner, 2026-12-02: "Any way we can use iOS send to functionality to receive the file?"): `expo-sharing`'s share extension on iOS and a share intent on Android, for zips and JSON files only. Each test app has its own extension and App Group (`app.versesandvinyl.ShareExtension` / `group.app.versesandvinyl`, and the `.preview` ones), so a backup moves from Verses & Vinyl to V&V Preview this way. A shared file closes the open song (saving it), opens My Songs and shows the same line as the menu. EAS makes the extension's credentials on one interactive iOS build per profile from the owner's Mac (done for both, #50), so the fallback of document types ("Open in") with no extension wasn't needed.
- **The same song already here** (same id): whichever copy has the newer edit time becomes the song and the other is saved as a version, so no words are lost. A newer copy coming in keeps the device's copy as "Your edits"; an older copy is kept as "From a backup". Same words count as already here, so importing a backup twice changes nothing. A song on the device from a newer app is never touched.
- **A song deleted on this device comes back** when a backup that has it is brought in: bringing songs back in is how a songwriter undoes a delete after the toast has gone. One import runs at a time.
- **What it says:** "Added 3 songs, updated 1", "kept 1 older copy as a version", "Every song was already here"; files that aren't songs ("Couldn't read 2 files") and songs from a newer app ("1 song needs a newer version of the app") are skipped and counted.

### 2026-12-02: Back up my songs: one zip through the share sheet; import in a follow-up
Decided by the session in #27, on the issue's defaults; the owner can overrule.
- **A zip, not a folder.** The share sheet (`expo-sharing`) takes one file, and Android cannot share a folder at all; a zip is one file the songwriter can save to Files, iCloud Drive, Google Drive or attach to an email, and a laptop opens with a double-click. It is made by `fflate`, a small pure-JavaScript zip library with no native code.
- **What is in it:** a folder `My Songs <date>/` with one `<title>.json` per song (the store's own song format, so it can be brought back in), named so it opens on macOS, Windows and Drive, and numbered when two songs share a title. Deleted songs and version history are left out; a song from a newer app is copied as it is.
- **"Back up my songs" lives in a menu** (☰ beside the "My Songs" heading), not as a button on the page. The owner, on testing it on the iPad (2026-12-02): "just having that button down at the bottom like that seems kind of amateur. We need a hamburger menu that has like backup songs in there", and the page should not turn into everything thrown on it. Library-wide actions (backup now, bringing songs back in with #49) go in that menu; the page keeps New song and the songs. Nothing leaves the device until the songwriter picks a place in the system sheet.
- **Importing the files back** (and prototype songs): #49, above.

### 2026-12-02: Two test apps, one per channel, updated by GitHub Actions
The owner wants each merge to `main` on their devices without anyone starting an update, and PR work kept apart from it ("we don't necessarily want main to overwrite preview"). Their answers to the options put to them (#46):
- **Two apps side by side**, not one app that switches channel. **"Verses & Vinyl"** (`APP_VARIANT=main`, build profile `main`) keeps the base id `app.versesandvinyl` and follows the `main` channel; installed over the earlier preview build it upgrades in place and keeps the songs, and at release it becomes the store app with the same id. **"V&V Preview"** (`APP_VARIANT=preview`) is `app.versesandvinyl.preview`, with an orange icon, on the `preview` channel; it is a separate, empty app.
- **GitHub Actions publish the updates** (`.github/workflows/eas-update.yml`), not sessions. A push to `main` publishes to `main` with the commit's first line; a push to a PR from this repository publishes to `preview` as `PR #<n>: <title> (<sha>)`, and the last PR pushed wins. Both only after `verify` passes, one at a time per channel. The job fails loudly when the commit's runtime version doesn't match the latest build of that profile: a native change needs a build first.
- **Defaults taken:** no PR comment with the update link (the check and its summary are enough); sessions no longer publish by hand; both profiles use the EAS `preview` environment.
- **Later:** V&V Preview's own id and scheme will need their own Google OAuth client and redirect when Google sign-in arrives (Phase 1), and its own iCloud container if it backs up.
- Production is unchanged: updates off, no URL, no channel. Turning updates on for the store build at release is a separate owner decision that changes `PRIVACY.md`.

### 2026-12-01: Chords over wrapped lyrics: measure a copy of the line (spike #33), pending the owner's iPad check
Decided by the session on the evidence a cloud session can get (the web export at four widths, and the React Native 0.88 and react-native-web sources); the owner could not run the device check that night, so this is the default the work proceeds on until they have.
- **Approach: `ChordLine` (`app/src/editor/ChordLine.tsx`, rules in `chordLayout.ts`).** A `Text` copy of the line with the same type and width lies on the editable field. Its `onTextLayout` gives where each visual line starts and its baseline, and a hidden `Text` that never wraps measures each chord's x. The type lives in one place (`lyricText.ts`), so the field and the copy can't drift. Chosen over one view per letter (the prototype's Chords mode), which can't wrap a long word at its hyphens like the field does and splits emoji such as ❤️.
- **Chords mode swaps the field for that same `Text`, made visible**, as the prototype swaps modes. Nothing reflows between modes, because it is the same layout. A tap becomes an offset in our code (`offsetAtPoint`) from the measured letter edges, not from a per-letter nested `Text`. Android resolves a tap on a nested `Text` to the nearest gap between letters, so it would pick the wrong letter on half of all taps. A tap never lands inside an accented letter or a joined emoji.
- **Chords sit 3 px above the capitals of their letter**, at the letter's left edge less 3 px (the prototype's `left: -3px`). Soft pills in Lyrics mode, bold in Chords mode, as in the prototype.
- **What the owner checks on the iPad** (long-press "My Songs" to open the comparison screen; PR #44 says how to install it): in Lyrics mode with "Show mirror" on, the red copy sits exactly on the black words of every line, including the long line, the accents, the emoji and the long hyphenated word, in portrait and landscape; each pill sits over its letter; typing in a line keeps its chords on their letters. In Chords mode, a tap on a letter puts a C on that letter, including on an emoji and on the first letter of a wrapped line. Then the "60-line song" timing for A. If the copy doesn't match the field on iOS, #34 does not start on this approach; the fallbacks are in the investigation.
Details and numbers: `docs/solutions/spikes/chords-over-wrapped-lyrics.md`.

### 2026-12-01: Over-the-air updates in test builds only, and a build identifier
The owner wants to push a JavaScript-only change to their devices without a new build ("I want to be able to push to a preview channel … we need a build identifier as well"), and chose, of the options put to them:
- **Test builds only.** `preview` builds (and, since 2026-12-02, `main` builds) take over-the-air updates from Expo's update service, each on its own channel (`preview`, and `main` for main builds). The production build has updates turned off, so the app songwriters install still talks only to their own iCloud Drive and Google Drive, and `PRIVACY.md` doesn't change. This is the one exception to the hard line on third-party hosts, and it covers test builds only.
- **A build identifier at the foot of My Songs**, on every build: app version and build number, the short git SHA of the running code, the channel, and `built-in` or the date of the running update (for example `v0.1.0 (12) · 47dfe35 · preview · update Dec 1`). The owner asked for the commit rather than the update id. A device check names the code it checked.
- **Updates are fetched on their own and offered in the version line, not forced.** A preview build checks when it comes to the foreground; on My Songs the footer gains "New version ready · Install". Ignored, the update installs on the next cold start. A long-press on the footer line checks at once. (Tried and dropped: a toast with Update and ✕, which "doesn't look like it's part of the app", owner, 2026-12-01.)

### 2026-11-30: Local features first, cloud backup after
The owner, on seeing the first build on their iPad: "I want to get to as much local functionality as we can." The editor epic (#38: line-by-line lyrics, undo, sections and arrange, chords, key and tempo, sharing, version history, tablet layouts) now runs before the cloud-backup half of Phase 1 (#9, #10, #13–#17), which also waits on the owner's developer accounts (#6). Songs are still saved on the device first and crash-safe (#11). Until automatic backup lands, a full-library export (#27) lets the songwriter keep a copy of every song wherever they choose. Print and PDF (#20) may follow the editor before backup. The roadmap's phases keep their content; only their order changes.

### 2026-11-29: Version 1 scope (concept v0.3)
From [`concept-v0.3.md`](concept-v0.3.md), after Nava's feedback on the prototype:
- **No AI in version 1.** Songs are written by people. The prototype's AI helper, sound prompts and artist profiles are parked; their fields stay optional in the schema so prototype data imports.
- **Protected automatically.** Every change saves on the device first and backs up to the songwriter's own iCloud Drive or Google Drive within seconds, with nothing to press. Backup is in the very first phase.
- **Several devices, one at a time.** Each device pulls the latest copy on open; editing one song on two devices at once is version 2.
- **Print and Google Docs** in version 1; plain lyrics and ChordPro through the share sheet.
- **No central server.** We never hold anyone's songs.
- **Platform:** Expo (React Native, TypeScript) for iPhone, iPad, Android phones and tablets, as a development build from day one (cloud storage needs native modules). The web build exists for automated tests only.

### 2026-11-30: Deletes leave a tombstone, saves keep the previous copy, unplayed sections stay
Three store decisions left open by #8, made in #11:
- **Tombstone.** Deleting a song replaces `songs/<id>.json` with `{ id, deleted: true, updatedAt, schemaVersion }`, so another device does not bring it back. The library index leaves it out. The song's versions stay, so Undo (which saves the song again over the tombstone) brings back its history too.
- **A `.bak` of the previous copy.** A save writes `<path>.tmp`, moves the old file to `<path>.bak`, then moves the temp file into place. The old copy is never removed before the new one is in place, and it stays until the next good save. Neither platform fsyncs, so a power cut can leave a just-saved file empty. When a song file won't parse, the store quarantines it and falls back to the `.bak`, then to the song's newest version. It costs one extra move per save and one extra small file per song.
- **When in doubt, words win over a delete.** If a song file is damaged and its `.bak` is the song, the store restores the song, even though the damaged file may have been a tombstone (a power cut right after a delete). The store can't tell which it was, and a deleted song that comes back can be deleted again; lost words can't be brought back.
- **Sections no longer played are kept**, not garbage-collected on save. Naming counts them so "Verse 2" never repeats after a delete, and they are small. We revisit if songs grow noticeably.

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
