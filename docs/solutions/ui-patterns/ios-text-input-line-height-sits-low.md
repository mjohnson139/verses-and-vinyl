---
title: On iPhone, chords stood far above the words in Lyrics mode
module: app
date: 2027-01-01
problem_type: ui_pattern
component: editor
severity: medium
tags: [chords, ChordLine, LineField, TextInput, lineHeight, baseline, ios]
symptoms:
  - "In Lyrics mode on iOS there is a gap of about 20 pt between a chord and its word; the web build shows none"
root_cause: "React Native centres the letters of a Text in its lineHeight on iOS, but not the letters of a TextInput."
resolution_type: code_fix
---

# On iPhone, chords stood far above the words in Lyrics mode

## Problem

`ChordLine` measures a hidden `Text` and draws the chords from its baseline. The words that you see are in a `TextInput`. In React Native 0.88, `RCTTextLayoutManager.mm` calls `RCTApplyBaselineOffset` for a `Text`. This puts the letters in the middle of the 60 pt line. Nothing calls it for a `TextInput`, so its letters sit at the bottom, about 20 pt lower. The web build does not have this difference, so no e2e test or baseline picture shows it.

## Fix

`LineField` moves up by `LYRIC_TEXT_RISE` (`lyricText.ts`) on iOS, times the text size of the device.

## Prevent

- Check chords over words on an iPhone after each React Native upgrade. If React Native starts to centre a `TextInput`, remove the shift.
- An e2e picture from the web build does not prove where iOS draws text.
