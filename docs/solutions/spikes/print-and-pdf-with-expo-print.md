---
title: Print a chord sheet and save it as a PDF with Expo Print (spike #20)
module: app, domain
date: 2026-12-05
problem_type: spike
component: export
severity: medium
tags: [print, pdf, expo-print, chord-sheet, monospace, page-size, wrapping]
---

## Question

Can the songwriter print a chord sheet, and save it as a PDF, through the system print dialog on iPhone, iPad and Android? Is it readable on US Letter and on A4? Do the chords stay over their letters?

**Answer, pending the owner's device check:** yes, with `expo-print` `printAsync({ html })` and an HTML sheet in a system monospace font. The print dialog also saves a PDF (iOS: Share, then Save to Files; Android: Save as PDF). Decision: `docs/decisions.md`, 2026-12-05.

## What was built

- `domain/src/chordSheet.ts`: the pure chord-sheet layout. `layoutLine(line, columns)` makes rows of `{ chords, lyric }`, where `chords[i]` sits over `lyric[i]` in a monospace font. `chordSheet(song, { columns })` writes the sections out in play order, with the same blank-line rules as `toChordPro`. Google Docs (#19) can use the same layout.
- `domain/src/chordSheetHtml.ts`: `chordSheetHtml(song)` makes a full HTML page: title, key and tempo, a label per section, then a bold chord row over each lyric row. All song text is escaped. The page has no script and no external URL.
- `app/src/editor/print.ts`: `printHtml(html)` over `Print.printAsync`. A cancelled dialog is not an error (iOS rejects with "Printer picker has been cancelled").
- A "Print chord sheet" button in the Export sheet.

## Options and results

1. **Font: system monospace or a bundled font.** We use the system font stack `Menlo, Consolas, 'Courier New', monospace`. iOS has Menlo; Android maps `monospace` to Droid Sans Mono or Cutive Mono. A bundled font makes the app bigger and gives no real gain for alignment, because any monospace font keeps the columns. A CDN font is not permitted (hard line).
2. **Page size: printer default or a picker.** We follow the printer default. The CSS has `@page { margin: 16mm }` and no size, so the same HTML fits Letter and A4. Chromium PDFs of a sample song at Letter and A4 (sandbox) show the same layout with no clipped line: [Letter](../../screenshots/20/sheet-Letter.pdf), [A4](../../screenshots/20/sheet-A4.pdf).
3. **Long lines: wrap or shrink.** We wrap. A4 is the narrower page: 210 mm − 32 mm = 178 mm. At 11 pt Menlo one character is about 2.33 mm, so about 76 characters fit. `PRINT_COLUMNS = 72` gives a margin. A line breaks at the last space at or before column 72 (inside a word only when the word is longer). Each chord goes with the piece that has its letter, so it stays over its letter on the next row. Shrinking the font makes a sheet hard to read at a music stand.

Page breaks: each chord and lyric pair has `break-inside: avoid`, and a section label stays with its first row. Section-aware page breaks and fit-to-page are version 2.

## Web build

`expo-print` on web prints the current page and ignores `html`. The web build is for tests only, so `print.web.ts` opens the HTML in a new window and calls `print()`. The e2e smoke does not click Print, because `window.print()` blocks headless Chromium.

## To check on devices

The owner prints, or saves a PDF, on iPhone, iPad and Android, at Letter and A4, and attaches the PDFs to #20.
