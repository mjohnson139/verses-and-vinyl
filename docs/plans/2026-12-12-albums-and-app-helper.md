# Albums and the app-wide helper (#136, #137): plan

Status: decided (owner, 2026-12-12). The owner chose Albums from three concepts (Shelves, Albums, Labels) and approved the helper design: "Albums all the way and the help looks good."

Concepts: the [concept canvas](https://claude.ai/artifact/3s1QCwpz9NsFSxfv7FXHNr). This plan holds the architecture and the contracts. The step list is in the issues of epics #136 and #137.

## Why

Owner, 2026-12-12: "we're going to need to make some concept of organizing the songs as the list gets longer … you need folders to keep songs, and then also maybe like a new or recent ones." And: "The AI should know how to do everything in the app that the app can do through the user interface, and then some … we don't add like a add folder button, just add a way for me to ask for that to like a little AI and have that like a pre-fill like ask."

## Albums

- **An album is a named, ordered list of songs.** A song can be on many albums. A track list holds each song once.
- **Shape** (`domain/src/albums.ts`):

  ```ts
  interface Album {
    id: ID;
    name: string;          // trimmed, 1..80 characters
    color: CoverColor;     // one of the app's cover colours
    trackIds: ID[];        // song ids, in play order, no repeats
    updatedAt: number;     // stamped by the caller
    schemaVersion: number;
  }
  ```

- **Album functions are pure** and never touch a song: `createAlbum`, `renameAlbum`, `setAlbumColor`, `deleteAlbum`, `addToAlbum`, `removeFromAlbum`, `moveTrack`. Deleting an album or removing a track never deletes a song.
- **A deleted song** stays in `trackIds`. The album skips it when it shows the tracks. An undo of the delete brings the track back with no extra step.
- **Views** (`domain/src/views.ts`), with the clock passed in:
  - All songs: the list of today, newest edit first.
  - Recent: edited in the last 14 days, newest edit first.
  - New: made in the last 14 days, newest first.

## Files

- **One file per album:** `albums/<id>.json` in the store folder, written the same way as `songs/<id>.json` (write, then rename). A deleted album is a tombstone, so a later sync does not bring it back.
- **The library index** (`index.json`) gets an optional `createdAt` for each song. For an older song, `createdAt` is the time of its first saved version, else its `updatedAt`. Old index files still load. #135 also adds optional fields to the index; whichever lands second rebases on the other.
- **Backups and restore** carry `albums/` next to `songs/`. A restore merges albums by id; the newer `updatedAt` wins.
- **No new package, no native change, no new host.**

## My Songs

- Under the title: view chips (All songs, Recent, New), then a row of album covers (small records in the album colour), then the song list. With no albums, the row is hidden.
- A tap on a cover opens the album screen: cover, name, track count, and the tracks in order (drag to reorder, remove, rename, colour, delete). On a tablet in two panes, the album opens in the right pane.
- **No "Add album" button.** With the helper on, the row ends with a small "Ask" cover that opens the Ask sheet with "Make an album called ".
- **With the helper off,** a song's "Add to album" picker (editor menu, and a long-press on a row) has a last row "New album…". This is the one plain way to make an album, so nobody is stuck without AI.
- The song row itself does not change in this work (#135 owns it).

## Action catalog

The helper can do what the app can do because both use the same code.

- **Every change is an action** in `domain/src/actions/`:

  ```ts
  interface Action<I> {
    name: string;            // e.g. 'createAlbum', 'setKey', 'newSong'
    description: string;     // one line, for the model
    input: JsonSchema;       // the subset that the domain validator supports
    examples: I[];           // each must pass `input`
    validate(raw: unknown, state: AppState): { ok: true; input: I } | { ok: false; reason: string };
    apply(state: AppState, input: I, ctx: { now: number; makeId: IdFactory }): AppState;
    destructive?: boolean;   // delete actions; start as Skip in a review
  }
  ```

  `AppState` is the songs and albums that an action can read or change. `apply` wraps the edit functions that exist (`song.ts`, `arrange.ts`, `details.ts`, `albums.ts`). It does not copy them.
- **Read tools** are not actions: `listSongs`, `listAlbums`, `readSong`, `search`. They change nothing.
- **One path for every change.** Screens call `runAction(name, input)` in `app/src/store`. `runAction` validates, applies, saves and records one undo step. A static check in `npm run verify` fails when a screen writes to the store in another way (#146).
- **Coverage is a test:** the tool list made from the catalog has one tool for each action (#145).

## Ask, propose, review

- The Ask sheet opens from a sparkle button on My Songs and in the editor, and from the "Ask" cover. Chips pre-fill the prompt.
- The app sends the ask with Claude tool use (same provider, key and model as the song chat, #59). The request holds song titles and short summaries. A whole song goes only when the model calls `readSong`.
- Read tools run at once. Change tools do not run: each call is validated and becomes one row of a proposal. A call that fails `validate` is dropped and the reply says so.
- The songwriter keeps or skips each row, then presses Apply. Apply runs the kept actions in order as one undo step. A destructive action starts as Skip. If the data changed while the helper worked, the review says so.
- **Hard lines stay:** the app sends only to `api.anthropic.com`, only with the helper on, only when the songwriter presses Ask (`docs/decisions.md`, 2026-12-10).

## Not in this plan

Print or export an album as a set (epic #18). Search on My Songs. Labels. Pictures on album covers. A second AI provider (#66).
