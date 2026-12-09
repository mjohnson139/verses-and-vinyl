---
title: Chords over wrapped lyric lines in React Native (spike #33)
module: app
date: 2026-12-01
problem_type: spike
component: editor
severity: high
tags: [chords, editor, text-layout, onTextLayout, wrapping, emoji, react-native-web, hit-testing]
---

## Question

How do we draw a chord exactly above its letter in a lyric line that wraps, on iPhone, iPad and Android, and turn a tap on a letter into a chord offset? The prototype does it with the DOM: `mirHTML` copies the line into a hidden layer over the `textarea` and reads each letter's position from it, and Chords mode (`chordHTML`) swaps the line for one button per letter. React Native has no DOM. And does the line stay one `TextInput` in Chords mode, or swap to a tappable `Text`?

**Answer, pending the owner's iPad check:** approach A, `ChordLine` (`app/src/editor/ChordLine.tsx`, rules in `chordLayout.ts`). Lyrics mode keeps the editable field and lays a transparent copy of the line over it as a `Text` with the same type and width. That copy's `onTextLayout` says where each visual line starts and where its baseline is, and a hidden `Text` that never wraps measures each chord's x. Chords mode swaps the field for that same `Text`, now visible, so nothing reflows, and turns a tap into an offset in our own code. Decision: `docs/decisions.md`, 2026-12-01.

## Options

| | How it finds a letter's position | Wraps like the field? | Taps |
|---|---|---|---|
| **A. Mirror and measure** (chosen) | A `Text` copy of the line, same type and width, over the field. `onTextLayout` gives each visual line's text, box and baseline. A hidden, unwrapped `Text` holds one row per offset ("the visual line up to here" plus a sentinel) and its line widths are the x positions. | Yes. Same text engine, same style, same width, nothing added to the text. | `onPress` on the `Text` gives `locationX/Y`; `offsetAtPoint` picks the letter from the measured boundaries. |
| **B. A view per letter** (the prototype's Chords mode) | Each word is a row of `Pressable` letters; the pill is a child of its letter. Exact by construction. | **No.** Flexbox wraps whole words. It can't break at a hyphen or inside a word that is wider than the line, and it loses kerning and emoji sequences. | Exact: each letter is a button. |
| C. Inline zero-width `View` markers inside the `Text` | The marker's layout gives the x. | **No.** An inline view is an object-replacement character (U+FFFC), which is a line-break opportunity, so a marker inside a word lets the copy wrap mid-word where the field doesn't. Rejected from the source, not built. | n/a |
| D. Monospace layout computed in a pure module | Arithmetic. | Only if we also reimplement the platform's line breaker; and a monospace font is a different look. Rejected. | Arithmetic. |
| Nested `<Text onPress>` per letter (taps only) | n/a | Same as A. | **No on Android.** `PreparedLayoutTextView.getTextOffsetAt` uses `Layout.getOffsetForHorizontal`, the *nearest insertion point*, so a tap on the left half of a letter resolves to the letter before it. Rejected from the source. |

## What the sources say (React Native 0.88.1, react-native-web 0.21)

- **iOS**: a `Text`'s lines come from `NSLayoutManager` with `lineFragmentPadding = 0` (`RCTTextLayoutManager.mm`). The multiline `TextInput` (`RCTUITextView.mm`) also sets `lineFragmentPadding = 0` and takes its padding as `textContainerInset`. So with the same font, line height, padding and width, both lay out with zero side padding. `onTextLayout` reports each line's `text`, `usedRect` (x, y, width, height) and the baseline as `ascender`.
- **Android**: `Text` and `TextInput` both default to `BREAK_STRATEGY_HIGH_QUALITY` and no hyphenation (`TextAttributeProps`, `ReactTextInputManager`). `ChordLine` and `LineField` now set `textBreakStrategy="highQuality"` explicitly (`lyricText.ts`) so neither can drift. `onTextLayout` (`FontMetricsUtil.kt`) reports `getLineWidth`, **which leaves out trailing spaces**, and `ascender = -getLineAscent`, so `y + ascender` is the baseline, as on iOS. That is why every measuring row ends in a sentinel (`|`) whose own width is taken off again: a row like "hello " then measures its space.
- **Web**: react-native-web has no `onTextLayout`. `textLines.web.ts` stands in for it in the e2e build only: it reads each letter's box with `Range.getClientRects`, groups the letters into lines, and leaves trailing spaces out like Android. Its baseline is an estimate. Taps: rn-web passes the DOM click, so `ChordLine` falls back to `offsetX/Y` when `locationX/Y` is missing.

## Measurements (web export, Chromium, Playwright)

Run with the comparison screen at 360, 390, 768 and 1024 px wide. Screenshots: `docs/screenshots/33/`.

- **Wrapping:** at every width, the mirror's visual line count matched the field's (`(scrollHeight − 4) / 60`), and its height matched the field's to the pixel, for every sample: short; a 99-character line that wraps 3 times at 360; accents; emoji; one 68-character hyphenated word; empty. With the mirror tinted red, there is no double image (`lyrics-390.png`).
- **Pill x vs the browser's own letter box:** within 0.5 px: 0 to 0.02 px for most chords, 0.45 px on "é" in "Café" and 0.4 px inside the long word (kerning: "Caf|" is measured where the line has "Café"). The end-of-line chord sits after the last letter as designed. The same at all four widths.
- **Taps (Chords mode, A):** the left edge of the first line → 0 ("H"/"A"); mid-line → the letter under the pointer; the left edge of a wrapped line → that line's first letter (34, "t" of "through"); right of the last letter → the end of the line (99).
- **B's failures, visible in `chords-390-edge.png`:** the long hyphenated word runs off the card instead of breaking after a hyphen as the field does; and "❤️" is drawn as a black "♥", because its variation selector becomes its own cell.
- **Cost of a 60-line song** (from toggle to every line placed, three runs each, ms, desktop Chromium; native will differ, see below):

| Mode | A | B |
|---|---|---|
| Lyrics | 120 – 142 | 198 – 366 |
| Chords (A measures every letter boundary) | 271 – 348 | 198 – 257 |

  Lyrics mode is where songs open, and A is cheaper there: one field, one copy and one small measuring `Text` per line with chords. In Chords mode A measures every boundary (O(n²) characters per visual line); on the web stand-in that is a DOM range per character, which native does not pay. These numbers say "same order of magnitude" and nothing finer.

## Known limits, for #34

- **One frame of lag while typing**: a chord pill moves after the field has re-laid out (the old spots stay up, so it doesn't blink).
- **Two chords close together overlap** (`D` and `Em` on "you 🎸"), as in the prototype. #34 decides whether to nudge pills apart. Fixed after the owner saw it: [chord pills on adjacent letters](../ui-patterns/chord-pills-overlap-on-adjacent-letters.md).
- **Taps skip the inside of accented letters and most emoji** (`tapStops`: combining marks, variation selectors, skin tones, ZWJ sequences). A flag (two regional indicators) can still be split by a tap; #34 can add that if it matters. Chord offsets themselves follow `charBoundaries`, which is the domain's rule.
- **An empty line** may report no layout on iOS and Android; `usableLines` stands in one empty line, so a chord can sit on a blank line and a tap there places one.
- **A late layout event** for the text before an edit is dropped (`usableLines` checks that the lines add up to the text; the measuring rows must match in number).
- **From review, for #34:** `showMirror` and `onPlaced` on `ChordLine` existed for the spike screen; #34 removed them with it. The keep-the-last-spots rule lives in the component and is untested; move it into `chordLayout.ts` if it grows.
- The pill sits 3 px above the cap height (`PILL_GAP`), from `capHeight`, which iOS and Android report. On web that is estimated.
- The measuring `Text` is 4000 wide (a row is at most one visual line of a 560-wide column), invisible and absolutely placed.

## What only a device can settle

Nothing above runs Apple's or Google's text engines. The owner's iPad check (decisions, 2026-12-01) is what confirms that the `TextInput` and the `Text` wrap identically on iOS: TextKit in `UITextView` vs `NSLayoutManager` in `Text`. If they don't, the fallback is to drop the field in Lyrics mode for a `Text` copy plus an invisible field (the prototype's split), or to wrap at our own measured breaks.

## How it was checked

`app/src/editor/__tests__/chordLayout.test.ts` (line starts, the sentinel rows, x from widths, placing, taps, emoji); `app/e2e/chords-spike.spec.ts` (the mirror's height equals the field's on the long line; a tap at the left edge is offset 0; the 60-line timing finishes); the probe script that produced the numbers above was throwaway and is described here rather than kept.
