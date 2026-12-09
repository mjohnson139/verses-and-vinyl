---
title: A screen with its own palette sticks out from the rest of the app
module: app
date: 2026-12-09
problem_type: ui_pattern
component: editor
severity: low
tags: [theme, colours, fonts, HistorySheet, design-consistency, review]
symptoms:
  - "The History sheet 'sticks out like a sore thumb' (owner, 2026-12-06)"
root_cause: "The record-crate restyle gave the History sheet a dark palette of its own in the sheet's files. No rule said that a screen must use the theme. No check looked for it."
resolution_type: code_fix
---

# A screen with its own palette sticks out from the rest of the app

## Problem

After PR 85, the History sheet was a dark "record crate" with its own `shop` palette. The owner said it "sticks out like a sore thumb", and that the direction is right (issue #88, 2026-12-06). The owner had asked for "something fun" in the same message, so the change was not out of scope. The cost was a screen that did not look like the rest of the app. Issue #89 puts it back on the app's colours.

## What works

- Colours and fonts come from `app/src/ui/theme.ts`. A screen that needs a new colour adds a token there.
- Epic #88 makes this a check. A unit test (R1) reads `HistorySheet.tsx` and `Vinyl.tsx` and fails on any hex or `rgb` colour outside the theme.
- A separate look is a product decision. The owner approves it, and `docs/decisions.md` records it.

## Prevent

- When a diff defines colours or fonts outside `app/src/ui/theme.ts`, or a screen has its own palette, the reviewer asks: did the owner approve a separate look? If not, use theme tokens.
- Compare a new screen's screenshot with the other screens at the same width.
