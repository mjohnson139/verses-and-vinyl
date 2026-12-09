---
title: Chord pills drew on top of each other on letters side by side
module: app
date: 2026-12-09
problem_type: ui_pattern
component: editor
severity: medium
tags: [chords, chordLayout, spreadSpots, pill, overlap, playwright, known-limit]
symptoms:
  - "Two chords on letters side by side: one pill is half under the other"
  - "The owner saw it on an iPhone in the PR 85 test, 2026-12-06"
root_cause: "A pill is wider than a letter. A pill sits at its letter's x. Two letters closer than one pill width give two pills that overlap."
resolution_type: code_fix
---

# Chord pills drew on top of each other on letters side by side

## Problem

A chord pill is about 30 to 50 pt wide. A letter is about 10 pt wide. When the songwriter puts chords on letters side by side, the pills overlap. One pill hides the other.

## Why the checks missed it

- The spike (#33) found it. The spike doc listed it as a "known limit" and left the choice to #34 ([chords over wrapped lyrics](../spikes/chords-over-wrapped-lyrics.md)).
- #34 (PR 45) copied the prototype and wrote "Pills close together overlap, as in the prototype". Nobody opened an issue and no test existed.
- The owner found it on an iPhone while testing PR 85, 2026-12-06. A known limit with no issue and no check reaches the owner.

## What works

- **`spreadSpots`** in `app/src/editor/chordLayout.ts`. On each visual line, a pill that would touch the pill before it moves right. It moves just enough to clear it, plus `PILL_SPACE` (3 pt). A pill with room stays over its letter. The width comes from `pillWidth(symbol)`, an estimate from the symbol length.
- **The e2e test** "chords on letters side by side never overlap, in either mode" (`app/e2e/smoke.spec.ts`). It places three chords on three letters side by side, then checks that no two pills overlap in Chords mode and in Lyrics mode. It fails without `spreadSpots`.

## Prevent

- A known limit from a spike is a bug that has no owner. When a spike lists one, open a `fix` or `chore` issue for it before the spike closes.
- Change `pillWidth` or the pill's font, padding or placement together with a run of the overlap e2e test. `pillWidth` is an estimate: a new font can make it too small.
- Run the overlap test at phone and tablet widths. Wrapped lines change which letters share a visual line.
