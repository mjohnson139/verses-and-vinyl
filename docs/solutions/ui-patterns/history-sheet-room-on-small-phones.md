---
title: The History sheet was too short and cramped on a phone, and the name field cut its placeholder
module: app
date: 2026-12-09
problem_type: ui_pattern
component: editor
severity: medium
tags: [sheet, HistorySheet, TextInput, small-phone, viewport, playwright, avoidKeyboard]
symptoms:
  - "The name field cut off its placeholder text"
  - "The sheet title wrapped beside the close button"
  - "The sheet was a short strip, with the controls crowded"
root_cause: "The sheet had a fixed maximum height and the field a height set for one line of text with no padding. Nobody looked at it on a small screen."
resolution_type: code_fix
---

# The History sheet was too short and cramped on a phone

## Problem

The owner tested the History sheet from PR 85 on an iPhone, 2026-12-06. The name field cut off its placeholder. The title wrapped. The sheet was short and the rows were crowded. The first e2e tests ran at one phone width and one tablet width, with the sheet in its default state. They did not check that every control fits.

## What works

- **A taller sheet.** `Sheet` takes `maxHeight` as a fraction of the window. History passes `0.92` (`HistorySheet.tsx`). The default is `0.9`.
- **A field tall enough for its text.** The name field is at least 44 pt tall and has padding. The text line, the top padding and the bottom padding must fit inside its client height.
- **The e2e test** "the History sheet has room for everything" (`app/e2e/smoke.spec.ts`). It runs at 390 x 844 (phone), 320 x 568 (small phone) and 1024 x 1366 (tablet). It checks that:
  - the name field is tall enough for its text and at least 44 pt tall;
  - the title is one line and clear of the close button;
  - the sheet is not a short strip;
  - a row's name, time and Compare button stay inside the row, apart.

## Prevent

- A new sheet, or a change to a sheet, gets the same test shape: open it at 320 x 568, at phone and at tablet size. Check that every control is visible and inside the viewport, and that no two controls overlap.
- A sheet with a text input also needs a device step with the keyboard up. The web build has no software keyboard. See [the keyboard and header on a real phone](keyboard-and-header-on-a-real-phone.md).
- Screenshot baselines at phone and tablet width catch a cramped layout that a bounding-box check misses. `app/e2e/visual.spec.ts` comes with #73 (PR 103). Until it lands, the reviewer looks at the screenshots in the PR.
- Type a very long name in the test. Real names are often longer than you expect.

## 2026-12-09: the placeholder sat too low on iOS

The calm History sheet (#89) put the name field and Save on one row. The `TextInput` had `flex: 1` in that row and `textAlignVertical: 'center'`. On the iOS preview build, the placeholder sat at the bottom of the field and was cut off. The web build and the e2e tests looked correct.

- Put a `TextInput` that shares a row inside its own `View`. Give the `View` the flex, and give the `TextInput` a fixed height with no vertical padding.
- Use `textAlignVertical` on Android only. It is an Android prop.
- `historyCalm.test.ts` checks the field's style, because the web build cannot show the bug. Check a changed text field on an iOS device before you call it done.
