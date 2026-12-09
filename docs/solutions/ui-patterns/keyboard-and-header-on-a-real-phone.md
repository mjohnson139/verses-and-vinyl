---
title: The editor header and keyboard felt wrong on an iPhone, and the web tests could not see it
module: app
date: 2026-12-09
problem_type: ui_pattern
component: editor
severity: high
tags: [keyboard, header, fold, keyboard-controller, reanimated, sheets, device-check, tier-c]
symptoms:
  - "With the keyboard up, the header took about a third of the screen and the song showed one line (owner, 2026-12-04)"
  - "The header did not come back after the keyboard went down (owner, iPhone, PR 56)"
  - "Keyboard, header, section bar and sheets felt 'very clunky' (owner, 2026-12-05)"
root_cause: "The web build has no software keyboard, so e2e tests cannot show keyboard layout. Two animation systems ran out of step. The editor had been judged only in a desktop browser."
resolution_type: code_fix
---

# The editor header and keyboard on a real phone

## Problem

Three problems reached the owner from the iPhone, one after the other.

1. **The header took a third of the screen with the keyboard up** (PR 56, 2026-12-04). The song showed one line. The fix: the header folds to its top row while the keyboard is up for a lyric line, and while the chord picker is open.
2. **The header did not come back.** A fully folded header is taken out of the layout. On iOS and Android its contents then measure zero height. The fold kept that zero as the height to open to. The fix: keep the last height measured while open. The web build lays hidden contents out in another way, so the e2e tests passed.
3. **The whole editor felt "very clunky"** (issue #57, 2026-12-05). The causes:
   - `KeyboardAvoidingView` and the 250 ms header fold had different start times and different curves, and the fold ran layout on the JS thread.
   - Android may not resize the window for the keyboard under edge-to-edge.
   - Nothing followed the keyboard frame by frame, so there was no swipe-to-dismiss.
   - The caret line was not kept clear of the bar.
   - The sheets were `Modal`s that slid with their scrim.

## What works (PR 58, #57)

- `react-native-keyboard-controller` and Reanimated: the header fold, the section bar and the song follow the keyboard on the UI thread. The song is a `KeyboardAwareScrollView`. The bar is a `KeyboardStickyView`. Numbers and `foldAmount` are pure in `app/src/editor/keyboardLayout.ts`, with tests.
- `app/src/ui/Sheet.tsx`: one sheet with a fading scrim, a spring, drag to close and `avoidKeyboard`.
- One motion vocabulary in `app/src/ui/motion.ts`.
- Nothing on the typing path animates layout on the JS thread (`docs/engineering-notes.md`).

## Why the checks missed it

The e2e tests run on the web export. It has no software keyboard, no touch drag and no haptics. Every one of the three problems showed on a real phone only. PR 56 and PR 58 both say so, and both put the check on the owner's device list. The lesson is to ask for that device step every time, with exact things to look at.

## Prevent

- Any change to the editor header, the keyboard handling, `LineField` or a sheet's `avoidKeyboard` needs a tier C device step in the preview message. Name what to check:
  - the header folds and comes back, several times in a row;
  - the section bar sits just above the keyboard;
  - the caret line stays in view on Enter and on join;
  - the keyboard and the sheet leave together;
  - Android: the bar is not under the keyboard.
- Do not call this work done on the e2e result. Write in the PR that the web build cannot show it.
- Keep the layout numbers in a pure module so a unit test can check them.
- See also [exit animations and sheets](exit-animations-and-sheets.md) and [line editor keys](line-editor-keys-in-react-native.md).
