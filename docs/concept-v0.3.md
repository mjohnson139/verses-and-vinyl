# Songwriting Workspace — Concept v0.3

Nov 29, 2026 · Matt Johnson
Live version of this doc: https://claude.ai/artifact/6kEYgzg2KYVcLUj6WSMh6Q (private; this file is the repo copy)

## Summary

Version 0.3 builds the first release around Nava's priorities: write songs, keep them safe in the cloud automatically, open and edit them on any of your devices, and print them or export them to Google Docs. Version 1 has no AI features by default (see the 2026-12-10 note below). The prototype (`prototype/index.html`, live at https://claude.ai/artifact/84zoHj78YpyteKRt6jRvLD) has already proved the editor, reusable sections, chords, export and version history.

Decisions this version locks in:

- **No AI in version 1 (superseded).** Songs are written by people. The prototype's AI helper, sound prompts and artist profiles are parked. *Update, 2026-12-10: the AI helper returns as an optional feature, off by default (`docs/decisions.md`, 2026-12-10). Sound prompts and artist profiles stay parked.*
- **Protected automatically.** Every change saves on the device first and backs up to the user's own iCloud Drive or Google Drive within seconds, with nothing to press.
- **Several devices, one at a time (version 1).** The same library opens and edits on phone and tablet; each device pulls the latest copy when it opens. Editing one song on two devices at the same moment is version 2.
- **Print and Google Docs.** Print a chord sheet, or export a song straight into a Google Doc.
- **No central server.** We never hold anyone's songs.
- **Platform:** Expo (React Native, TypeScript) for iPhone, iPad, Android phones and tablets.

Change from v0.2: v0.2 planned optional AI as the last phase. Nava's feedback removes AI from version 1 and moves cloud protection to the first build.

## What the prototype taught us

The prototype confirmed the core editing model and surfaced two real-use fixes from Nava's testing. Everything below is built and live in the prototype.

| Area | What we built | What we learned |
| --- | --- | --- |
| Lyric editing | Lyrics mode with chords shown above the words | Lines must wrap. Single-line fields broke the layout when Nava wrote long lines; wrapped text with a matching chord layer fixed it. |
| Pasting | Pasting several lines splits them into separate lyric lines | People paste drafts from Notes; this has to just work. |
| Chords | Tap a letter to place a chord; nudge letter by letter; swap; delete | Storing chords as character offsets holds up through typing, line splits and joins. |
| Sections | Linked repeats, Make Unique, move up or down, delete with Undo | A dashed border and a "Linked" badge make shared choruses clear. |
| Library | Song list, new song, delete with Undo, autosave | Blank songs left untouched should be thrown away. |
| Sound | Sound page: artist profile, sound text, tempo, key, instrumental, live prompt | In version 1 as the Sound tab, without artist profiles (`docs/decisions.md`, 2026-12-12). |
| Export | Lyrics with [section] tags, ChordPro, sound prompt, sound brief | The lyrics format pastes straight into Flow Music's Compose screen. |
| AI helper | Ask, Feedback, Sound ideas, Rhymes, Line check, Chord ideas | Optional, off by default (epic #59; `docs/decisions.md`, 2026-12-10). Was parked for version 1. Watching each change play out, then keeping or skipping it, made AI edits feel safe. |
| History | Versions for every applied change and manual saves; compare and partial restore | A light, git-like log is enough; nobody needs branches. |
| People | Nava tested the app | Nava dislikes AI for songwriting. The helper is therefore optional and off by default (2026-12-10). |

## Product principles

The songwriter owns the song and the data.

1. **Creative ownership first.** Nothing changes a song without the songwriter seeing it and choosing to keep it.
2. **Private by design.** Songs stay on the device and back up automatically to the user's own cloud account. We store nothing about users or their songs.
3. **No central server.** Backup, sync and sharing work without a backend we operate.
4. **No AI in version 1 (superseded).** The songwriter writes every word. If AI ever returns, it is opt-in and invisible when off. *Update, 2026-12-10: it returns that way, with the songwriter's own Anthropic key (`docs/decisions.md`, 2026-12-10).*
5. **Structure is explicit.** Sections, repeats and chords are data, not formatted text.
6. **One continuous song.** The editor has no page breaks; printing and export resolve the arrangement.
7. **Phone-first, tablet-great.** Every action works one-handed on a phone and comfortably with a pencil or keyboard on a tablet.
8. **Undo everything.** Every edit can be undone, and saved versions let anyone roll a song back.
9. **Themes change looks, not features.** The Creative theme ships first; Studio follows.

## Feature scope

Version 1 is song writing, automatic cloud protection, multi-device access, printing and Google Docs export. Everything AI-related is out of version 1, except the optional song helper (2026-12-10 update).

| Capability | Version 1 | Version 2 or later |
| --- | --- | --- |
| Song library | Create, open, rename, delete with Undo, autosave | Folders, tags, search |
| Lyrics and chords | Lyrics and Chords modes, wrapping, tap-to-place chords, nudge, swap | Chord diagrams, capo and transpose |
| Sections | Verse, chorus, bridge; linked repeats; Make Unique; move; delete | Custom section types, drag to reorder |
| Cloud protection | Automatic backup to the user's iCloud Drive or Google Drive on every change; backup status always visible | Encrypted backups |
| Multiple devices | Same library on phone and tablet, edited one device at a time; restore on a new device by signing in | Editing one song on two devices at once; sharing with a co-writer |
| Version history | Saved versions, compare and restore | Named milestones |
| Print | Chord sheet with chords above lyrics, sections in play order | Fit-to-page, section-aware page breaks |
| Export | Google Docs; plain lyrics and ChordPro through the share sheet | ChordPro import, PDF |
| Themes | Creative | Studio |
| Sound page and artist profiles | Not in version 1 | Possible later; parked from the prototype |
| AI features | None by default; an optional song helper, off by default, with the songwriter's own Anthropic key (epic #59) | A second provider (#66, not decided); on-device models |

## Data model

The prototype's model carries over almost unchanged. Sound fields and artist profiles stay in the schema as optional fields so prototype data imports cleanly, but version 1 has no UI for them. All ids are random strings generated on the device.

```ts
type ID = string;
type SectionKind = 'verse' | 'chorus' | 'bridge' | 'intro' | 'outro' | 'custom';

interface Song {
  id: ID;
  title: string;
  sections: Record<ID, Section>;     // content, shared by linked repeats
  arrangement: SectionOccurrence[];   // play order; repeats point at the same section
  sound?: string;                     // parked: free-text sound description
  key?: string;                       // e.g. 'G major', or ''
  bpm?: number | null;
  instrumental?: boolean;             // parked
  profileId?: ID | null;              // parked: artist profile
  updatedAt: number;                  // ms since epoch, for sync
  schemaVersion: number;
}
interface Section { id: ID; kind: SectionKind; name: string; lines: LyricLine[]; }
interface SectionOccurrence { id: ID; sectionId: ID; }
interface LyricLine { id: ID; text: string; chords: ChordAnchor[]; }
interface ChordAnchor { id: ID; symbol: string; offset: number; } // UTF-16 offset at a character boundary

interface Version {
  id: ID; at: number;
  by: 'you' | 'device';               // 'device' = a copy kept from another device's edit
  msg: string;                        // e.g. 'Your edits', 'From another device', a saved name
  snapshot: Omit<Song, 'id' | 'updatedAt'>;
}
```

Rules the prototype settled:

- Inserting text before a chord moves the chord with its letter; deleting the letter under a chord keeps the chord at the cut.
- Splitting a line moves chords after the cursor to the new line; joining shifts them by the first line's length.
- Pasting several lines splits them into lyric lines, each keeping its chords.
- Deleting a section occurrence removes it from the arrangement only; linked copies keep the content.
- Make Unique copies the section with new line and chord ids and keeps the occurrence id.
- Versions are snapshots, not diffs; the app keeps the latest 60 per song.

## Storage and sync

Every song is saved on the device first and backed up automatically to the user's own iCloud Drive or Google Drive, so a lost or broken phone never loses a song, and we never hold anyone's data.

Architecture (text version of the doc's diagram):

```text
┌─ Your phone or tablet ─────────────────┐
│  Editor (lyrics, chords, sections,     │ ── on Export ──▶  Google Docs (new Doc per export)
│          history)                      │
│        ▲▼                              │
│  Local store — THE MAIN COPY           │
│  (one file per song, works offline)    │
│        ▲▼                              │
│  Sync engine                           │ ◀── sync ──▶  iCloud Drive (iPhone/iPad, user's account)
│  (newest edit wins, other copy kept)   │ ◀── sync ──▶  Google Drive (any device, user's account)
└────────────────────────────────────────┘
No server of ours anywhere in this picture.
```

The device copy is the working copy and works fully offline; the cloud copy is the safety net and the way songs reach the user's other devices.

**Automatic protection (version 1)**

- First launch asks once: back up to iCloud Drive or Google Drive. After that there is nothing to press.
- Every change saves locally at once and uploads in the background within a few seconds; offline changes upload when the connection returns.
- A backup status sits on every screen: "Backed up 1 min ago", "Waiting for connection" or "Not backed up: tap to fix".
- If a backup has not succeeded for 24 hours, the app says so plainly.
- Version history is backed up too, so an accidental change can be rolled back on any device.
- A new phone or tablet: install the app, sign in to the same iCloud or Google account, and the whole library appears.

**Library.** `react-native-cloud-storage` gives one API for both clouds: iCloud through a native CloudKit module on iOS and Google Drive through its REST API on every platform, with an Expo config plugin (https://react-native-cloud-storage.oss.kuatsu.de/docs). It can use a hidden app folder or the user's visible Drive folder; we default to the hidden app folder. To be confirmed in a spike.

**File layout**

```text
songs/<songId>.json
versions/<songId>/<versionId>.json
settings.json
```

**Several devices, one at a time (version 1)**

- Each device pulls the latest copy of every song when the app opens or comes back to the foreground, and before a song is opened.
- While a song is open, other devices see it as "Being edited on Nava's iPad" for a few minutes, a gentle hint rather than a lock.
- If two devices did edit the same song offline, the newest change wins and the other copy is saved as a "From another device" version, so nothing is lost.
- A deleted song leaves a small tombstone file so another device does not bring it back.
- iCloud works on iPhone and iPad; Google Drive works on every device, including iPhone, so a mixed iPhone and Android household can share one library.

**Version 2: two devices at once.** Live editing of the same song on two devices needs merging at the line level. It builds on the same files and is out of version 1.

## Platform

One Expo codebase in TypeScript ships to iPhone, iPad, Android phones and Android tablets; the web build stays for automated testing only.

- **Development builds from day one.** iCloud and Google Drive access need native modules, which Expo Go cannot load, so we work in an Expo development build.
- **Editor approach.** Each lyric line is a wrapping multi-line text field with a matching layer behind it that positions chords. Both use the same font, width and wrapping rules, so chords stay over their letters on every wrapped line. Chords mode lays out each letter as a tap target.
- **Tablet layout.** On iPad and Android tablets the song sits in a centred column with version history in a side panel; keyboard shortcuts for undo, redo and mode switching.
- **Shared domain code.** Song model, chord anchoring, arrangement edits, version compare and the export formats are plain TypeScript with unit tests, ported from the prototype.
- **Testing.** Unit tests for the domain; device tests on an iPhone, an iPad and one Android phone for typing, wrapping, pasting and sync.

## AI

**Update, 2026-12-10:** the song helper is optional. It is off by default and invisible when off. Model access is the songwriter's own Anthropic API key, kept in the device keychain. The app calls `api.anthropic.com` directly and sends the song and the request only when the songwriter asks. See `docs/decisions.md`, 2026-12-10, and epic #59.

The text below is the earlier plan. Version 1 had no AI features: no helper, no suggestions, no AI buttons anywhere.

The prototype's AI work (Ask with animated review, feedback, rhymes, line check, chord ideas, sound ideas) stays in the prototype as a record of what is possible. If AI is ever added, it will be opt-in, invisible when off, and connected with the user's own provider account so there is still no server of ours. A non-AI rhyming dictionary (for example built on the open CMUdict pronunciation data) is a possible later feature if Nava wants one.

## Print and export

Version 1 gets a song onto paper or into Google Docs in two taps; repeated sections are written out in play order everywhere.

| Output | What the user gets | How |
| --- | --- | --- |
| Print | Title, section labels, chords above lyrics, readable on US Letter or A4 | The phone's print dialog (Expo Print), which also saves a PDF |
| Google Docs | A new Google Doc in the user's Drive with the song laid out like the printed sheet | Google sign-in with access only to files the app creates; the song is uploaded and converted to a Google Doc. Chords sit above lyrics in a monospaced font so they line up |
| Lyrics | `[Verse 1]` label, the lines, a blank line between sections | Share sheet or copy |
| ChordPro | `{title}`, `{start_of_verse: Verse 1}` blocks, chords inline as `[G]` | Share sheet, for chord apps |

Google Docs export works for iCloud users too: they sign in to Google only when they export. A full-library export (one JSON file per song) doubles as a manual backup and moves prototype songs into the app.

## Roadmap

Five phases take the prototype to a store-ready version 1, with automatic backup in the very first build and no AI phase. Each phase ends at a gate that real use has to pass; no dates are set yet.

1. **Foundation and backup** — Expo development build, domain model and tests from the prototype, local store, automatic cloud backup.
   *Gate: songs back up on their own and restore on a new phone.*
2. **Editor** — Lyrics and Chords modes with wrapping, sections and arrange, undo, history, phone and tablet layouts.
   *Gate: Nava writes a full song on iPhone and iPad.*
3. **Several devices** — latest copy on every device, being-edited hints, conflict handling, import from the prototype.
   *Gate: edit on phone, then iPad, offline too, and nothing is lost.*
4. **Print and Google Docs** — chord sheet printing and PDF, Google Docs export, lyrics and ChordPro through the share sheet.
   *Gate: Nava prints and exports her own songs.*
5. **Launch** — TestFlight and Play testing, store listings. Version 2 adds live editing on two devices.

## Open decisions and risks

The biggest unknowns are how reliable automatic backup feels in daily use and how well chords line up in a Google Doc; both need a spike before we commit.

| Decision or risk | Options | Leaning and next step |
| --- | --- | --- |
| Local store | SQLite, or one JSON file per song | JSON files mirror the cloud layout; spike both for speed with 200 songs |
| Backup reliability | Background upload on every change; retry queue; status on every screen | Test airplane mode, low battery, app killed mid-upload, iCloud signed out |
| Offline edits on two devices | Newest wins per song; or merge per section | Newest wins, other copy kept as a version; merging comes with version 2 |
| iPhone users on Google Drive | iCloud only on iOS; or let iOS users pick Google Drive | Offer both on iOS so mixed iPhone and Android households can share a library |
| Google Docs layout | Monospaced chord lines over lyrics; or a two-row table per line | Spike both with long lines and check them on Google Docs mobile |
| Google sign-in for iCloud users | Sign in only when exporting; or skip Google Docs for them | Sign in at first export, ask for access to app-created files only |
| Printing | Expo Print on native | Spike the print and PDF flow on iPhone and iPad |
| Version 2 live editing | Line-level merge; or a lock per song | Decide after version 1 is in daily use |
| Young users | Age ratings, no data collection, no AI unless the songwriter turns on the helper | Review App Store and Google Play rules for teen users before launch |
| App name | Open | Pick before store listings |

## About the prototype

`prototype/index.html` is a single-file web app built in claude.ai. It is the behaviour reference for the editor: chord anchoring, wrapping, pasting, linked sections, arrange, history, and export formats. It also contains the AI helper, which is ported under epic #59 (`docs/decisions.md`, 2026-12-10), and parked features (sound page, artist profiles) that are **not** in version 1. Its storage and AI calls use claude.ai's artifact runtime (`window.claude`), which does not exist outside claude.ai; opened as a local file it runs in memory only and shows "Not saving here". Port its logic, not its plumbing.
