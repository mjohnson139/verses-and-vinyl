# End-to-end tests

These tests run in Chromium against the web export in `app/dist`.

## Files

- `smoke.spec.ts` checks how the app behaves.
- `screenshots.spec.ts` writes pictures for pull requests. It does not compare them.
- `visual.spec.ts` compares each layout with a saved picture (a baseline).

## What the visual tests check

The visual tests open the app at two sizes:

- phone: 390 x 844
- tablet: 1024 x 1366

At each size they take a picture of these screens and compare it with the baseline:

- the library, and the library menu
- the editor in Lyrics mode and in Chords mode
- the Key and tempo sheet, the Arrange sheet, the History sheet and the Export sheet
- the chord picker and the chord edit sheet

A test fails when more than 600 pixels differ. A layout shift of 4 pixels changes more than 12,000 pixels at both widths, so it fails.

The tests make each picture the same on every run:

- The clock is fixed, so "2 h ago" labels do not change.
- Random ids are fixed, so record colors do not change.
- The browser asks for reduced motion, so the spinning records stay still.
- The build label shows the commit. The test masks it.

## Run the visual tests

1. Go to the repo root and run `npm ci`.
2. Run `npm run export:web -w app`.
3. Go to `app/`.
4. Run `npx playwright test visual --trace off`.

If a test fails, open `app/test-results/`. It holds the expected picture, the actual picture and a diff picture.

## Change a baseline on purpose

Do this only when the layout change is wanted.

1. Run `npm run export:web -w app` from the repo root.
2. Go to `app/`.
3. Run `npx playwright test visual --update-snapshots --trace off`.
4. Look at each changed PNG in `app/e2e/__screenshots__/visual.spec.ts/`.
5. Commit the new PNGs.
6. In the PR, say why the baseline changed.

The baselines have no platform name in the file name. Make them on Linux, the same as CI. Pictures from macOS or Windows will not match.

## Fonts

The visual tests use one font file from the repo for all text (`fonts/LiberationSans-Regular.ttf`). The e2e browser sees no other font: `fonts/fonts.conf` hides the system fonts and fixes the rendering. Each machine has different system fonts, and a different font changes thousands of pixels. With the repo font, a baseline made in a cloud session also passes in CI. The app does not use this font. Check the real fonts on a device.
