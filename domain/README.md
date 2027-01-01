# @verses-and-vinyl/domain

The song model and the editing rules, in plain TypeScript. No React, no React Native, no Expo; it runs in Node for tests and on Hermes in the app.

| Module | What it holds | Ported from (`prototype/index.html`) |
| --- | --- | --- |
| `types.ts` | `Song`, `Section`, `SectionOccurrence`, `LyricLine`, `ChordAnchor`, `Version` | concept v0.3 "Data model" |
| `anchors.ts` | Chord offsets through typing, paste, Enter and Backspace; place, swap, remove, nudge | `onText`, `onKey`, `place`, `swapChord`, `removeChord`, `nudge`, `bounds` |
| `song.ts` | New songs, blank songs, adding sections, Repeat chorus, line edits inside a song | `newSong`, `isBlank`, `addSection`, `repeatChorus`, `withLines` |
| `arrange.ts` | Move and delete occurrences, Make Unique | `moveOcc`, `deleteOcc`, `makeUnique` |
| `export.ts` | Plain lyrics, ChordPro and Suno lyrics | `exportText`, `cpLine` |
| `chart.ts` | Capo, meter, credits, bar maps, start times | new (#261) |
| `songText.ts` | Reads ChordPro, Suno lyrics, chords above lyrics and plain lyrics | new (#261) |
| `versions.ts` | Snapshots, the 60-version cap, "same content" | `vbody`, `addVersion`, `sig`, `lineSig`, `checkpoint` |

```bash
npm test -w domain        # from the repo root
npm run verify -w domain  # typecheck, lint, tests
```

The rules and the reasons behind them are in [`docs/engineering-notes.md`](../docs/engineering-notes.md#invariants).
