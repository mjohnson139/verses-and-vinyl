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
- The browser asks for reduced motion, so nothing is caught half-way through an animation.
- The build label shows the commit. The test masks it.

## Where the baselines come from

The baselines come from CI's Linux runner. A cloud session or a laptop draws text a little differently, even with the repo font, so the visual tests run only in CI. To run them on another machine, set `VISUAL=1`. Expect text differences there.

## Run the visual tests

1. Go to the repo root and run `npm ci`.
2. Run `npm run export:web -w app`.
3. Go to `app/`.
4. Run `VISUAL=1 npx playwright test visual --trace off`.

If a test fails, open `app/test-results/`. It holds the expected picture, the actual picture and a diff picture.

## Change a baseline on purpose

Do this only when the layout change is wanted.

1. Push the change. The CI `e2e` job fails on the visual tests.
2. Open the failed `e2e` job. Copy the job id: the number after `/job/` in its URL.
3. At the repo root, run `node app/e2e/baselines-from-ci.mjs <job-id>`. It writes the new pictures from the job log into `app/e2e/__screenshots__/visual.spec.ts/`.
4. Look at each changed PNG.
5. Commit the new PNGs.
6. In the PR, say why the baseline changed.

A new screen has no baseline yet. CI writes its picture and fails the first time. Do the same steps.

## Fonts

The visual tests use one font file from the repo for all text (`fonts/LiberationSans-Regular.ttf`). The e2e browser sees no other font: `fonts/fonts.conf` hides the system fonts and fixes the rendering. This keeps the pictures the same when the CI runner's fonts change. The app does not use this font. Check the real fonts on a device.
