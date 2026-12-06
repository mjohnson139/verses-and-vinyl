---
title: Exit animations that outlive their screen, and a sheet whose exit swallows taps (Reanimated 4, React Native Modal)
module: app
date: 2026-12-05
problem_type: ui_pattern
component: editor
severity: medium
tags: [reanimated, layout-animations, exiting, modal, bottom-sheet, gestures, react-native-web]
symptoms:
  - "Leaving a song, its sections (and chord pills, the toast, the edit sheet) fade out over My Songs for a moment"
  - "Right after placing a chord, a tap on the next letter does nothing for about half a second"
  - "On the web build, a section with an entering animation can't take focus, and a test reading a pill's position mid-glide gets the wrong number"
root_cause: Reanimated plays nested exiting animations when an ancestor unmounts; a React Native Modal is its own window and takes every touch until it is hidden, including during the sheet's closing spring
resolution_type: pattern
---

# Exit animations that outlive their screen, and a sheet whose exit swallows taps

Issue #57 (PR #58). Reanimated 4.7 and React Native 0.88 (the versions in `app/package.json`). Found in review by reading the code and the libraries' sources; the device checklist in PR #58 covers the native behaviour.

## 1. Nested exiting animations play when a parent unmounts

**Symptom.** Sections, chord pills, the toast and the chord edit sheet each have an `exiting` animation, for when they leave while the screen stays (Undo of an added section, a removed chord). Leaving the editor unmounts the whole `EditorScreen`, and Reanimated still plays every nested `exiting` animation: the song's sections would fade out on top of My Songs for 160 ms. The same happens to a toast on My Songs when a song opens.

**Cause.** Reanimated runs the exiting animations of descendants when an ancestor is removed. That is why `LayoutAnimationConfig` has `skipExiting` ("skip exiting animations of children when the config is unmounted").

**Fix.** Wrap each screen that holds exiting animations in `<LayoutAnimationConfig skipExiting>` (`EditorScreen.tsx`, the My Songs branch in `App.tsx`). Children removed while the screen stays still animate out; the screen leaving takes them at once. Do the same for any new screen or sheet whose children have `exiting`.

## 2. A Modal sheet swallows taps for its whole exit

**Symptom.** `app/src/ui/Sheet.tsx` keeps its Modal visible while the closing spring runs (about 0.4 to 0.7 s with `spring.sheet`), then hides it. Placing a chord closes the picker; a tap on the next letter during that time lands on the Modal's window and is lost. `pointerEvents="none"` on the scrim and sheet doesn't help: the Modal is a separate native window on iOS and Android, so touches never reach the page under it.

**Fix.** `Sheet` has an `inline` mode: the scrim and sheet are drawn in the page (an absolutely positioned overlay, `pointerEvents="box-none"` on its root, and `none` on the scrim and sheet while closing), so taps go straight through as soon as it starts to close. The app's root `GestureHandlerRootView` covers the drag; Android back is a `BackHandler` registered while it is open (a Modal gets it from `onRequestClose`). The chord picker used `inline` until #79 made it a popover (`app/src/ui/Popover.tsx`); since #30 the Arrange sheet uses it (rendered at `EditorScreen`'s root, after the song, unclipped, so the delete toast rendered after it stays above it and its Undo can be tapped). Key & tempo stays in a Modal because it is rendered inside the header's `Fold`, which clips; nothing needs a quick tap after it.

**Rule of thumb.** A sheet the songwriter closes and then immediately taps past (pickers in a fast loop) goes `inline`, rendered where it isn't clipped. A sheet that opens from somewhere that clips it, or that must cover the status bar, uses the Modal.

## 3. Entering and layout animations on the web build

The web export exists for the e2e only, and two of its behaviours differ from native:

- An element with an `entering` animation stays hidden until its animation starts, so a lyric line inside a just-added section couldn't take focus (`toBeFocused` failed). Sections have no entering animation on web (`SECTION_IN` in `EditorScreen.tsx`).
- A `layout` transition moves a pill over several frames, and a test that reads its position the moment it starts moving gets a midway value. Chord pills don't glide on web (`GLIDE` in `ChordLine.tsx`).

Both are guarded with `Platform.OS === 'web'` and a comment. Native keeps the motion. Related: react-native-web doesn't turn `accessibilityState.selected` into `aria-selected`, so `ModeSwitch.tsx` passes `aria-selected` too.

## Prevent

- New `exiting` animations: check the screen they live in has `LayoutAnimationConfig skipExiting`.
- New sheets: decide `inline` or Modal by the rule of thumb above; say which in the PR.
- New entering or layout animations: run the e2e; if one fails only because of motion, guard the web build in the app (with a comment), never by weakening the test.
