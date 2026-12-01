---
title: Enter, Backspace at the start and paste in a one-field-per-line editor (React Native and react-native-web)
module: app
date: 2026-12-01
problem_type: ui_pattern
component: editor
severity: medium
tags: [editor, textinput, react-native, react-native-web, keyboard, focus, caret]
symptoms:
  - "Enter in a wrapping (multiline) TextInput types a newline instead of starting a new lyric line"
  - "submitBehavior works on iOS and Android but Enter still types a newline on the web build"
  - "There is no cross-platform way to read the caret at the moment a key is pressed"
root_cause: a wrapping field must be multiline, and each platform reports Return, Backspace and the caret differently; react-native-web ignores submitBehavior
resolution_type: pattern
---

# Enter, Backspace at the start and paste in a one-field-per-line editor

Issue #26. React Native 0.88 and react-native-web 0.21 (the versions in `app/package.json`), read from the installed sources in `node_modules`. The native paths still need checking on devices; the device checklist in the PR for #26 covers them.

## The problem

Each lyric line is its own field, and a long line has to wrap, so the field must be `multiline`. In a multiline field, Return types a newline, `onSubmitEditing` doesn't fire by default, and Backspace at the start of a field deletes nothing and changes no text, so `onChangeText` never hears about it. The editor needs three things the platforms don't share: catch Enter before it types, see Backspace at the start, and know where the caret was when the key went down.

## What each platform does

| | iOS and Android | Web (react-native-web) |
| --- | --- | --- |
| Return in a multiline field | `submitBehavior="submit"` stops the newline and fires `onSubmitEditing`; the keyboard stays up | `submitBehavior` is ignored. Its `handleKeyDown` calls `onKeyPress` first and only submits a multiline field if `blurOnSubmit` is true, which would also blur it. So: `e.preventDefault()` in `onKeyPress` for Enter without Shift and not composing |
| Backspace at the start | `onKeyPress` with `key: 'Backspace'`, which the RN docs say fires before `onChange` | `onKeyPress` (it is the keydown handler) |
| The caret when the key goes down | the last `onSelectionChange`, kept in a ref | read `selectionStart`/`selectionEnd` from the event target. The textarea `select` event behind `onSelectionChange` doesn't fire for a collapsed caret |
| Placing the caret on another line | `ref.focus()` then `ref.setSelection(at, at)` | the ref is the textarea: `focus()` then `setSelectionRange(at, at)` (react-native-web adds no `setSelection`) |
| The field growing with its text | automatic with `multiline` and `scrollEnabled={false}` | doesn't grow. `onContentSizeChange` only fires on input and never shrinks, so port the prototype's `fitLyric`: height `auto`, then `max(64, scrollHeight)`, on every text change and window resize |

## The pattern

- The rules are pure (`app/src/editor/lineEdit.ts`): `enter`, `backspace` and `typeText` take the song and return the next song plus where the caret goes. The field (`LineField.tsx`) only catches keys; the screen only moves focus.
- **Belt and braces for Enter.** If a line break still reaches `onChangeText` (a hardware keyboard, Shift+Enter on the web, an IME that ignores `submitBehavior`), `typeText` treats a single inserted break with nothing else changed as Enter (`typedBreakAt`). More than one break is a paste: split into lines, caret at the end of the last one. So every path ends in the same result.
- **Backspace joins only at offset 0 with nothing selected.** Anything else returns `null` and the field deletes as usual. On the first line of a section there is nothing to join and nothing happens, as in the prototype.
- **Focus after an edit** is a pending `{occurrence:line, at}` applied in a layout effect after the render that mounts the new line. The key includes the occurrence, because a linked chorus renders the same line twice and focus must stay in the copy being typed in. The caret is set again on the next animation frame, because on native the new text can land after the first `setSelection`.

## Watch for

- **Android `onKeyPress` order.** If a keyboard reported Backspace after the deletion and the selection change, deleting the first letter of a line would also join it. The RN docs promise the other order; the device checklist includes "delete the first letter with Backspace: the line must not join".
- **iOS keyboard bounce.** Enter and Backspace unmount or mount a field while another takes focus. Focusing in a layout effect keeps it in the same frame; if the keyboard still flickers on a device, that is the place to look.
- `blurOnSubmit` is deprecated in favour of `submitBehavior` on native but is the only switch react-native-web reads. Don't set it: it would blur the field on the web.
