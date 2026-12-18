---
title: "A new song needs its made time in the list in memory, not only in the index"
module: library
date: 2026-12-18
problem_type: logic_error
component: app
severity: medium
tags: [my-songs, new-view, createdAt, index, upsertEntry, e2e]
applies_when:
  - "A view of My Songs filters on a field that only the library index holds"
  - "A song row is added or changed in memory with upsertEntry"
---

# A new song needs its made time in the list in memory, not only in the index

## Symptom

Owner, 2026-12-18, preview 61cae70: "I have a brand new song named Dropout that doesn't show up under new." The song was in Singles and Recent. It was not in New until the app restarted.

## Cause

- The store writes `createdAt` in `index.json` at a new song's first save (`app/src/store/core.ts`, `saveSong`). The song file does not hold it.
- The list on screen is a copy in memory. `upsertEntry` (`app/src/library/library.ts`) kept `createdAt` from the song's old row. A new song has no old row, so its row had no `createdAt`.
- `newSongs` (`domain/src/views.ts`) leaves out a row with no `createdAt`. That is correct for an older song, so the song stayed out of New.
- `sameEntries` did not compare `createdAt`, so the launch rescan also kept the stale list. Only a cold start read the index again.

## Why the checks missed it

The R2 unit tests and the R5 e2e of epic #136 start from a seeded index that already has `createdAt`. No check made a song in the app and then looked in New.

## Fix (PR #222)

- `goLibrary` in `app/App.tsx` reads the store's row after the flush and uses its `createdAt`. The store value replaces the row's own time.
- `upsertEntry(list, song, createdAt?)` uses `createdAt` only for a song with no row. An older row with no time stays without one.
- In two panes, the open new song gets `song.updatedAt` as a first guess. The store value replaces it on leave.
- `sameEntries` compares `createdAt`.

## Prevention

- e2e in `app/e2e/albums.spec.ts`: make a song in the app, go back, tap New (390 × 844), and the same in two panes (1180 × 820) with an older song that must stay out.
- When a view filters on a field that only the index holds, test it from a song made in the app, not only from a seeded index.
