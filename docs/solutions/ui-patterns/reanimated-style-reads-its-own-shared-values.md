---
title: An animated style that reads a shared value through a helper function does not update on web
module: app
date: 2026-12-12
problem_type: ui_pattern
component: editor
severity: low
tags: [reanimated, worklets, web, ModeSwitch, animation]
symptoms:
  - "On the web build, the tab labels of the Lyrics / Chords / Sound switch kept the colours of the tab before"
root_cause: "The useAnimatedStyle closures called a small worklet helper that read progress.get(). On web, Reanimated finds a style's inputs from the shared values in the style's own closure, so it did not see progress and did not run the style again when progress changed."
resolution_type: pattern
---

# An animated style that reads a shared value through a helper function does not update on web

## Problem

In issue #134, `ModeSwitch` got a third tab. Each tab's label colour and icon opacity came from `useAnimatedStyle(() => … away() …)`, where `away` was a worklet that read `progress.get()`. In the web export, the thumb moved, but each label kept the colour of the tab before. A screenshot after a wait of 3 s showed it; the e2e checks of `aria-selected` did not.

## What works

Read the shared value inside each `useAnimatedStyle` callback itself:

```ts
const ink = useAnimatedStyle(() => ({
  color: interpolateColor(Math.min(1, Math.abs(progress.get() - index)), [0, 1], ['#FFFFFF', color.segInk]),
}));
```

## Prevent

- In review, look for a `useAnimatedStyle` or `useDerivedValue` callback that reads shared values only through another function. Move the read into the callback.
- Look at a screenshot of the end state of an animation, not only at the state in the DOM.
