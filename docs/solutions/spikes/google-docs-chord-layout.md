---
title: Google Docs layout for chords over lyrics (spike #19)
module: domain
date: 2026-12-09
problem_type: spike
component: export
severity: medium
tags: [google-docs, export, chords, monospace, table, drive-upload, docs-api, drive.file]
---

## Question

How does a song look in a Google Doc so that each chord stays over the right letter? We must check long lines, and we must check Google Docs mobile as well as desktop. Concept v0.3 lists two layouts: monospace chord lines, or a two-row table per line. It also lists two upload methods: Drive upload with conversion, or the Docs API.

**Answer: the monospace layout (variant A).** The owner opened both samples in Google Docs and chose it on 2026-12-10: "Monospaced all the way." Decision: `docs/decisions.md`, 2026-12-10.

## What is in the repo

| File | What it does |
|---|---|
| `domain/src/chordSheet.ts` | The pure layout. Each line becomes rows of a chord row over a lyric row, wrapped at a column count. It comes from open PR 74 (print). One fix is added here (see "Bug found"). |
| `domain/src/docsHtml.ts` | `docsMonospaceHtml` (variant A) and `docsTableHtml` (variant B). Pure strings. |
| `domain/src/__tests__/chordSheet.property.test.ts` | Property tests, 1000 runs each. |
| `scripts/docs-layout-samples.mjs` | Writes the two sample HTML files. Run: `node scripts/docs-layout-samples.mjs <folder>`. No network. |

The sample song has lines longer than 90 characters, chords near the end of a line, a chord after the last letter, a word of 100 characters, an emoji, accented letters, and `<`, `&` and quotes in the title.

## The two variants

### A. Monospace

Each line is two paragraphs. The top one holds the chords (bold, pink). The bottom one holds the lyric. Both use Courier New (Roboto Mono is the second choice) at 11pt.

- **Spaces.** Docs often drops `white-space: pre` when it converts HTML. It also merges runs of plain spaces. So every space is written as `&nbsp;`. The test checks that no plain space is left in a row.
- **Page width.** Letter with 1 inch margins gives 468pt. A4 with 1 inch margins gives 451pt. Courier New and Roboto Mono are 0.6 em wide, so one character is 6.6pt at 11pt. A4 gives 451 / 6.6 = 68.3 columns. We use 68 (`DOCS_MONOSPACE_COLUMNS`). It fits both pages.
- **Long lines.** We wrap them ourselves, at the last space before column 68. A word longer than 68 characters breaks inside the word. A chord goes with the piece that holds its letter. Spaces are `&nbsp;`, so Docs never wraps a row again on a page that is wide enough.
- **Risk.** On a phone, Docs may show the Doc in a narrow reflow view. Then a 68-column row is wider than the screen. Docs wraps the row, and the chord row and the lyric row wrap at different places. This is the main thing the owner must check.
- **Emoji.** The layout counts UTF-16 units. An emoji counts as 2 and may look wider or narrower in the font. A chord after an emoji can look a little off.

### B. Table

Each line is a table with two rows and no borders. There is one cell per chord segment. The lyric is cut at each chord offset. The chord is in the top cell. The font is proportional (the Docs default).

- A chord is always in the same column as its segment. A chord wider than its text makes the column wider. So the chord stays over its letter in any font.
- Text before the first chord has an empty chord cell. A chord after the last letter has an empty lyric cell.
- Spaces at the edge of a cell are `&nbsp;`. Docs trims them in a cell.
- A small empty paragraph follows each table. Docs can join two tables with nothing between them.
- **Long lines.** Docs does not wrap a table row as one line. A table wider than the page makes Docs shrink the columns. Text in a cell then wraps inside the cell, and the chord row and the lyric row can look wrong. We do not wrap variant B. A song with long lines may need many cells per line. This is unknown until the owner opens the sample. If it fails, we can cut each line into several tables at about the same width as 68 characters.

## Upload method

| | Drive upload with conversion | Docs API `batchUpdate` |
|---|---|---|
| How | `files.create` (multipart upload). The metadata says `mimeType: application/vnd.google-apps.document`. The body is `text/html`. Google converts it. | `documents.create`, then `documents.batchUpdate` with `insertText`, `updateTextStyle`, `updateParagraphStyle`, `insertTable`. |
| Our code | Small. We build one string. | Large. We compute every index ourselves. A table must be inserted first, then read back, then filled in a second request. |
| Control of fonts and layout | Low. Google decides what to keep. We find out by testing (the owner's check). | High. Each style is explicit. |
| Both variants | Yes, if the converter keeps the `&nbsp;`, the font and the table. Unknown. | Yes. |
| Scope | `drive.file` (a file the app creates). Unknown: that the conversion also works with only this scope. Check before we build. | `drive.file` for the file. The Docs API scope list is not confirmed in this spike. Unknown. |
| Failure mode | The converter changes the look in a way we cannot fix. | More code, more requests, more tests. |

What is known: the Drive guide says an upload that asks for conversion to a Google Workspace format is not supported when the app picks the file ID itself. So let Drive make the ID. The Docs table guide says we cannot insert a table and write into its cells in one `batchUpdate`. Not confirmed: the exact list of import formats, and the exact scope names for the Docs API. Read the current Google pages again before the build.

## Scope and sign-in for iCloud users

Ask for `drive.file` at the first export (issue 3). The app then sees only files it created. Nothing else in the songwriter's Drive is read. A songwriter who uses iCloud for backup still signs in to Google for this one export. The sign-in is the songwriter's own, and nothing goes to our servers (we have none).

## Bug found by the property test

A word longer than the column count broke inside an emoji. That cut a surrogate pair in two and gave broken characters in both rows. `chordSheet.ts` now moves the break one unit left, so the pair stays whole (if the width is one, the whole pair stays and the row is two units wide). The fix is in the same commit as the test. The module comes from PR 74, so PR 74 needs the same fix. Tell its reviewer.

## Rules the property test proves (1000 runs each, widths 12 to 80)

- The lyric text is never lost or changed. Only the spaces at a break are dropped.
- Each chord is over its letter. A chord moves right only when it would touch the previous symbol. Then it sits one space after it. It never moves left.
- A lyric row is never longer than the column count. A chord row can be longer: a chord at the right edge, or a chain of pushed chords, must overflow. We allow the length of the last symbol plus one space for each pushed symbol.
- A break never splits an emoji.

## Owner device checklist

Use a computer first, then a phone.

1. Open `docs-sample-monospace.html` and `docs-sample-table.html` from the project thread. Save them on the computer.
2. Open Google Drive in a browser. Drag both files into Drive.
3. In Drive, right-click the first file. Choose Open with, then Google Docs. Do the same for the second file.
4. Look at each Doc on the computer. Check:
   - Each chord is over the right letter.
   - The font in variant A is monospace.
   - Long lines (more than 90 characters): they wrap, and the chord row stays with its lyric row.
   - The line with a 100-character word.
   - The emoji line, the accented letters and the title with `<`, `&` and quotes.
   - Variant B: no borders, and no table wider than the page.
5. Open the Google Docs app on an iPhone. Open both Docs. Repeat the checks in step 4.
6. Open the Google Docs app on an Android phone. Repeat the checks.
7. On each phone, turn Print layout on, then off. Say which setting keeps the chords over the letters.
8. Take a screenshot of each Doc on the computer and on each phone. Put them in the PR.
9. Tell us which variant you prefer, and what is wrong with the other one.

## Decision

The owner chose variant A on 2026-12-10 (`docs/decisions.md`). The recommendation was:

1. **Layout: variant A, monospace at 68 columns**, unless the phone check shows the rows wrap apart. Reasons: we control the line breaks, a chord is always over its letter in a fixed-width font, and it looks like the print page. Variant B has a risk with long lines that we cannot control, and it has many cells to convert.
2. **Upload method: Drive upload with conversion of HTML.** Reasons: the code is small, it needs one request, and it works with `drive.file`. Use the Docs API only if the owner finds the converter breaks variant A (for example it drops `&nbsp;` or the font).
3. **Scope: `drive.file`, asked at the first export.**

If the phone check shows variant A wraps apart on narrow screens, the fallback is variant B with each line cut into tables of about 68 characters.
