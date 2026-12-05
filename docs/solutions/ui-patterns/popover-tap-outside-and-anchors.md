---
title: A popover with no scrim, anchored to a letter (React Native, Reanimated 4, react-native-web)
module: app
date: 2026-12-05
problem_type: ui_pattern
component: editor
severity: medium
tags: [popover, responder, pressable, measureInWindow, react-native-web, playwright, reanimated]
symptoms:
  - "Every lyric line on the web build is 'not enabled' to Playwright after wrapping the song in a disabled Pressable"
  - "A tap on empty space should close the popover, but a tap on a letter should move it"
root_cause: "A disabled Pressable renders aria-disabled on web, and Playwright treats every descendant of an aria-disabled element as disabled"
resolution_type: code_fix
---

# A popover with no scrim, anchored to a letter

## Problem

The chord picker became a popover at the tapped letter (#79). It has no scrim, so a tap on another letter can move it. That needs two things a sheet with a scrim never needed: a way to close it from a tap on empty space without stealing taps from letters and chords, and the letter's position on screen.

## What failed

- **A `Pressable` around the song's content**, `disabled` unless the picker is open. On the web build every `textarea` inside it became "not enabled" to Playwright and every Lyrics-mode test timed out on `fill`. react-native-web renders a disabled `Pressable` with `aria-disabled="true"`, and Playwright's enabled check looks at ancestors' `aria-disabled` too. A screen reader would read the lines as disabled for the same reason.

## What works

- **A plain `View` with responder props** around the content (`EditorScreen.tsx`): `onStartShouldSetResponder={() => picker !== null}` and `onResponderRelease={closePicker}`. The responder system offers the touch to the deepest view first, so a letter's `Text onPress` and a pill's `Pressable` still win; the `View` only gets taps on empty space. A scroll takes the responder away, so a drag doesn't close it through this path (`onScrollBeginDrag` closes it instead). No ARIA attributes on web.
- **The anchor from `measureInWindow`.** `ChordLine` already knows the letter's box in its own coordinates (`letterBox`). In an effect keyed on that box it measures its own root view in window coordinates and adds the box. `Popover` measures its own full-screen container the same way and subtracts, so the two agree on every platform without knowing about the status bar or the header. Measure the line's root, not the animated highlight box: an entering animation's transform would be in the numbers.
- **Place once per anchor, not per height change.** `Popover` places itself when it opens (after its content's first `onLayout`) and when the anchor moves. When the content changes height it keeps its side and maximum height; above the letter it is positioned by `bottom`, so it grows away from its arrow. Build your own is a second page that slides in beside the first, so the height doesn't change at all.
- **Scale about the arrow tip** with translate + scale instead of `transformOrigin` (whose array and string forms differ between React Native and react-native-web): for scale `s` about point `(px, py)` of a box centred at `(cx, cy)`, translate by `((px - cx)(1 - s), (py - cy)(1 - s))` then scale.

## Prevent

- Don't wrap editable content in a `disabled` `Pressable` for a tap-outside handler. Use responder props on a `View`.
- Check a popover's placement rules in a pure module with tests (`app/src/ui/popoverLayout.ts`, `__tests__/popoverLayout.test.ts`), and its position in e2e at phone and tablet widths (`smoke.spec.ts`, "the popover opens at the tapped letter").
