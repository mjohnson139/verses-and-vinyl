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
  - "On an iPhone, after a popover under an upper line, a tap on the last line shows only the popover's title strip"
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
- **Position by `top` only, in both placements.** The first version used `top` below the letter and `bottom` above it, from one `useAnimatedStyle`. Reanimated does not remove a key that an animated style stops returning: after a popover below one line moved above a lower line, the old `top` stayed and the new `bottom` was added, and the popover was squeezed to about 30 pt between them (owner's iPhone, preview 4da67f2). Now above the letter `top` is the arrow edge less the measured height. The e2e test "the popover is whole when it moves from below one line to above a lower line" fails on the old code. Return the same keys from an animated style in every branch.
- **Scale about the arrow tip** with translate + scale instead of `transformOrigin` (whose array and string forms differ between React Native and react-native-web): for scale `s` about point `(px, py)` of a box centred at `(cx, cy)`, translate by `((px - cx)(1 - s), (py - cy)(1 - s))` then scale.

## Why the checks missed it

The first e2e tests opened the popover below one line, and above one line, but never moved it from one placement to the other. The web build applies the style again from nothing, so it showed no fault. The owner found it on an iPhone (issue #79, PR 80). The new e2e test moves the popover between the two placements.

## Prevent

- Don't wrap editable content in a `disabled` `Pressable` for a tap-outside handler. Use responder props on a `View`.
- Never switch which style keys a `useAnimatedStyle` returns (`top` in one branch, `bottom` in another): the old key stays applied.
- A change to `Popover.tsx` or any `useAnimatedStyle` needs a test that moves the element between its states (below to above, open to closed), and a device step in the preview message: the web build hides this fault.
- Check a popover's placement rules in a pure module with tests (`app/src/ui/popoverLayout.ts`, `__tests__/popoverLayout.test.ts`), and its position in e2e at phone and tablet widths (`smoke.spec.ts`, "the popover opens at the tapped letter").
