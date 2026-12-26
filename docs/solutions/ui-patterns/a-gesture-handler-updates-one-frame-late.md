---
title: "A new gesture handler works one frame late"
module: app
date: 2026-12-26
problem_type: ui_bug
component: editor
severity: medium
tags: [gesture-handler, react, e2e, animation, ci]
applies_when:
  - "A react-native-gesture-handler callback reads props or state that can change while the view stays"
  - "An e2e test taps a view that slides in with a Modal"
---

# A new gesture handler works one frame late

## Problem

On the play screen (#256), a tap on Lower showed the lower keys. A touch right after that played the old, higher note. It failed on GitHub (`note 55`, not `note 43`) and passed in the cloud session, where frames are fast.

## Cause

The gesture was made again on each render, and its callbacks held the `keys` of that render. `GestureDetector` passes a new callback on in `ghQueueMicrotask`. On the web that is `requestAnimationFrame`, so the old callback works until the next frame. On a phone it is `setImmediate`: the time is shorter, but it is not zero.

## Solution

Make the gesture one time, with `useMemo`. Let it read the current data from an object that a `useLayoutEffect` updates (`fingers.show(keys)` in `app/src/editor/PlayScreen.tsx`). This also stops a new handler on each note.

## Prevention

- The test "the keys play the new octave at once, also when frames are slow" in `app/e2e/notes.spec.ts` makes each frame one second late. Use this method for other gestures.
- React Native Web shows the first frame of a Modal hidden, at its end position, and then starts the slide. A test that waits only for `y = 0` can measure too early. `openPlay` in the same file also waits for the opacity and for the animations to end.
