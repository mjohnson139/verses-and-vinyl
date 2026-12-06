---
title: Native navigation and input controls in Expo and React Native apps (research, December 2026)
module: app
date: 2026-12-06
problem_type: spike
component: navigation, sheets, menus, haptics, motion
severity: medium
tags: [expo-router, react-native-screens, form-sheet, expo-ui, swiftui, jetpack-compose, liquid-glass, haptics, keyboard-controller, reanimated, menus, history-sheet]
---

## Question

The owner said (2026-12-06): the navigation and the input controls are "not as delightful as I want" and do not "feel as native as I want". The new History sheet (the record crate, PR 85 and the 2026-12-06 entry in `docs/decisions.md`) "sticks out like a sore thumb", but the direction is correct.

What do well-regarded Expo and React Native apps, and the libraries that they use, do for navigation and input controls in late 2026? What must this app change, and how do we make the History sheet calm so that it fits the rest of the app?

**Answer, short:**

1. Use the platform for the frame of the app: the stack, the sheets, the menus and the switches. Use our own design for the song itself: the lyric lines, the chords, the section cards and the chord popover.
2. Make the History sheet the same light, pink-and-cream sheet as the rest of the app. Keep one small record detail. Remove the dark theme, the spinning, the bounce and the burst.
3. Move to a native stack (Expo Router `Stack`, on `react-native-screens`) and to native sheets and menus in steps. Each step has a check. The native steps need new `main` and `preview` builds, so the owner merges them.

A demo prototype shows each interaction as it is today and as it can be: see "Demo prototype" below.

## What the app does today

Source: the code on `main` at commit `5d97edd` (Expo SDK 58, React Native 0.88).

| Interaction | Today | File |
|---|---|---|
| My Songs to a song, and back | No router. `App.tsx` swaps the two screens with React state. There is no push animation. iOS has no edge swipe to go back. Android back is a `BackHandler`. | `app/App.tsx` |
| Library menu (☰) | Our own card on a scrim, with two items. | `app/src/screens/LibraryScreen.tsx` |
| Delete a song | A ✕ button on each row, then a toast with Undo. | `LibraryScreen.tsx` |
| Editor header | Our own row: "‹ My Songs", History (clock), Undo, Redo. Icons are drawn with views. | `EditorScreen.tsx`, `HistoryButtons.tsx` |
| Lyrics / Chords | Our own segmented switch with a springing thumb. | `ModeSwitch.tsx` |
| Key & tempo | Our own sheet (`Sheet.tsx`) in a `Modal`. | `SongDetails.tsx`, `ui/Sheet.tsx` |
| Arrange | Our own sheet, drawn in the page (`inline`). | `ArrangeSheet.tsx` |
| Chord picker | Our own popover at the tapped letter, with an arrow. | `ChordPicker.tsx`, `ui/Popover.tsx` |
| Chord edit (nudge, swap, delete) | Our own dark floating sheet, no scrim. | `ChordEditSheet.tsx` |
| History | Our own sheet, drawn in the page, in a dark "record shop" theme with spinning records, a note burst and bounces. | `HistorySheet.tsx`, `ui/Vinyl.tsx` |
| Compare | A full-screen `Modal`. | `CompareView.tsx` |
| Keyboard | `react-native-keyboard-controller` 1.22.7: the bar rides on the keyboard, the header folds, drag down to dismiss. | `EditorScreen.tsx`, `keyboardLayout.ts` |
| Motion | Reanimated 4.7 and one vocabulary in `ui/motion.ts`. | `ui/motion.ts` |
| Haptics | `expo-haptics`, seven named haptics, `impactAsync` and `notificationAsync` on both platforms. | `ui/haptics.ts` |

Summary: almost every control is our own. The keyboard work (#57) is already at the level of the best apps. The parts that feel "not native" are the frame: the screen change, the sheets, the menus, the header and the switch. These are the parts that people use in every other app on their phone, so they notice when ours act differently.

## What the libraries offer now (December 2026)

### Navigation: Expo Router Stack and react-native-screens

- **Expo Router 58 (SDK 58, 2026-11-30) makes Native Tabs and `Stack.Toolbar` stable.** On iOS 26 and later, the stack header uses the native Liquid Glass look by default. The title colour changes with the content that scrolls below it. `enableLegacyHeaderAppearance()` keeps the old look. `react-native-screens` 4.30.1 ships with it. [Expo Router SDK 58](https://expo.dev/blog/expo-router-sdk-58-even-more-native)
- `Stack.Toolbar` puts native header buttons and bottom toolbars on iOS and Android. This is the native home for Undo, Redo and History.
- A native stack gives, at no cost: the push and pop animation of the platform, the iOS edge swipe to go back, and Android's predictive back.
- **Native Tabs do not fit this app.** The app has no tabs: it has a list and a song. Do not add tabs to get the glass tab bar. [Native tabs](https://docs.expo.dev/router/advanced/native-tabs/)
- The two-pane tablet layout (`docs/decisions.md`, 2026-12-05) can stay our own layout inside one route. `@expo/ui` also has a SwiftUI `NavigationSplitView`, but that is iOS only. [Expo UI SwiftUI](https://docs.expo.dev/versions/v58.0.0/sdk/ui/swift-ui/)

### Sheets: formSheet, @expo/ui BottomSheet, True Sheet, or our own

- **Expo Router `presentation: "formSheet"`** shows a route as a native sheet. `sheetAllowedDetents` sets the stops (for example `[0.5, 1]`), `sheetGrabberVisible` shows the grabber. A transparent `contentStyle` gives the Liquid Glass background on iOS 26. Limits: custom footers and animation that follows the sheet. [Apple Maps style sheets](https://expo.dev/blog/how-to-create-apple-maps-style-liquid-glass-sheets), [Expo building-native-ui guidance](https://tessl.io/registry/skills/github/expo/skills/building-native-ui)
- **`@expo/ui/community/bottom-sheet`** is a drop-in for `@gorhom/bottom-sheet`. It is a SwiftUI sheet on iOS, a Compose `ModalBottomSheet` on Android and a `<dialog>` on web. The platform does the gesture and the animation. Keyboard props and custom backdrops do nothing. [BottomSheet drop-in](https://docs.expo.dev/versions/v58.0.0/sdk/ui/drop-in-replacements/bottomsheet/)
- **True Sheet 4.0** (2026-10-28) is a native sheet library with a new layout engine and Expo Router support. Bluesky's team recommends it for custom sheets. [True Sheet](https://sheet.lodev09.com/blog)
- **Our own `Sheet.tsx` is still correct where the page must stay live under the sheet.** Arrange needs its toast on top, and taps must reach the page while it closes (`docs/decisions.md`, 2026-12-05). A native sheet is a separate window and cannot do this.
- The 2026-12-05 decision against `@gorhom/bottom-sheet` stays valid. The new options are native, not gorhom.

### Menus and context menus

- **`@expo/ui/community/menu`** is a drop-in for `MenuView` from `@react-native-menu/menu`. On iOS it is a SwiftUI `Menu` (tap) or `ContextMenu` (long press, with a blurred preview). On Android it is a Compose `DropdownMenu`. It has destructive items (red), disabled items, and icons (SF Symbols on iOS, Material Symbols on Android). [Menu drop-in](https://docs.expo.dev/versions/v58.0.0/sdk/ui/drop-in-replacements/menu/)
- Expo Router `Link.Menu` and `Link.Preview` give long-press menus and previews on links, "following iOS conventions". [Expo guidance](https://tessl.io/registry/skills/github/expo/skills/building-native-ui)
- Bluesky used `zeego` and `react-native-ios-context-menu` for the same job (seen in a fork's `package.json`, an older version). [Fork package.json](https://www.github.com/kairusds-testing/clearsky/blob/main/package.json)

### Native controls: Expo UI (SwiftUI and Jetpack Compose)

- **Expo UI became stable in SDK 56** (2026-05-26). It is in the default template. Universal components (`Host`, `Button`, `Switch`, `Picker`, `Row`, `Column`) render SwiftUI on iOS and Compose on Android. Web support is "experimental". [Expo UI stable](https://expo.dev/blog/expo-ui-stable-sdk-56)
- Drop-ins under `@expo/ui/community` include `segmented-control`, `picker`, `slider`, `datetimepicker`, `menu` and `bottom-sheet`. Most need one changed import.
- The SwiftUI set has `ContextMenu`, `Menu`, `Picker`, `Popover`, `ConfirmationDialog`, `SwipeActions`, `Toolbar` and the `glassEffect` modifier (iOS 26). [Expo UI SwiftUI](https://docs.expo.dev/versions/v58.0.0/sdk/ui/swift-ui/)

### Liquid Glass (iOS 26)

- The native header, toolbar, tab bar and sheets get Liquid Glass with no work. This is the main reason to use them.
- `expo-glass-effect` (`GlassView`) draws glass on our own views. It falls back to a plain `View` on Android and before iOS 26. Check `isGlassEffectAPIAvailable()` before use, and `AccessibilityInfo.isReduceTransparencyEnabled()` for people who turn the effect down. Do not set opacity below 1 on a glass view. [Glass effect](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/)
- Recommendation: do not paint glass on our own cards. Let the system chrome be glass, and keep the song's paper look. Glass on content makes lyrics harder to read.

### Keyboard

- `react-native-keyboard-controller` is in the Expo SDK 58 third-party list, at version 1.22.7, the version that the app uses. It also has `KeyboardToolbar` (previous, next, done). [Keyboard controller in SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/keyboard-controller/)
- No change is necessary. The section bar already does the job of a keyboard toolbar. The risk is a text field inside a native sheet (History's name field, the tempo field): a native sheet moves for the keyboard by itself. Test it before the move.

### Haptics

- `expo-haptics` (SDK 58): on Android, `impactAsync` and `notificationAsync` are simulated with the `Vibrator` API and are not recommended. Use `performAndroidHapticsAsync` (for example `Segment_Tick`, `Confirm`, `Reject`, `Toggle_On`, `Long_Press`), which uses the device's haptic engine. On iOS, haptics do nothing in Low Power Mode or when the person turns them off. [Expo Haptics](https://docs.expo.dev/versions/v58.0.0/sdk/haptics/)
- Native switches, pickers and menus play their own haptics. When we change to them, remove our own haptic for that control, so that it does not play two times.
- Android's principles: use haptics for clear, short confirmations, not for decoration. [Android haptics principles](https://developer.android.com/develop/ui/views/haptics/haptics-principles)

### Motion

- Keep Reanimated and the one motion vocabulary. Native navigation and sheets bring the platform's own springs, so our springs are for our own content only.
- Bluesky's lessons (a Bluesky engineer, "React Native, and the native feel"): use the native stack; use native page sheets ("swipe-to-dismiss for free"); smooth layout changes with Reanimated `LinearTransition`, `FadeIn`, `FadeOut`; give a press a small scale (about 0.98); use hairline borders. "There's no silver bullet … look closely at other apps and try to reproduce what they do." [Samuel, Bluesky](https://whtwnd.com/samuel.bsky.team/3l777nhz4h32w)

## Real apps and their stacks

Only what a source confirms.

| App | What the source confirms | Source |
|---|---|---|
| Bluesky (React Native, open source) | Native stack navigator; composer as a native `pageSheet`; Reanimated layout animations; a press-scale component; True Sheet recommended for custom sheets. An older fork lists `@react-navigation/native-stack`, `react-native-screens`, `@gorhom/bottom-sheet`, `zeego`, `@react-native-menu/menu`, `react-native-ios-context-menu`, `react-native-haptic-feedback`, Reanimated and Gesture Handler. | [Bluesky blog post](https://whtwnd.com/samuel.bsky.team/3l777nhz4h32w), [fork package.json](https://www.github.com/kairusds-testing/clearsky/blob/main/package.json) |
| udictio (iOS, Expo) | Expo Router for "native navigation, search, toolbars, and form sheets"; `expo-glass-effect` used selectively with fallbacks; `@expo/ui` SwiftUI controls; Skia and Reanimated for one special effect. | [Expo blog](https://expo.dev/blog/building-a-native-first-social-platform-with-expo) |
| Expo App Awards 2026 winners (Chime, Supernova, Rips, Doodle Brawl, TrainAR) | The article names no navigation, menu or haptics library. Rips uses about 40 Expo packages and its own Swift and Kotlin modules; Doodle Brawl draws on one Skia canvas. | [Expo App Awards 2026](https://expo.dev/blog/expo-app-awards-2026-winners) |

The pattern is the same in each: native frame (stack, sheets, toolbars), and the app's own design and motion only where the app is different from other apps. For udictio that is the topic page and one effect. For us that is the song.

## Recommendations for Verses & Vinyl

Each row says what to change, why, and how hard it is to undo (`.github/dev-process.md`, "Verification and success rubrics", rule 8). "Native" means the step adds a native module, so it needs new `main` and `preview` builds before an over-the-air update can carry it.

| # | Change | Why | Undo cost |
|---|---|---|---|
| 1 | **Calm the History sheet** (below). | It is the screen that the owner says sticks out. | Easy: one screen, JavaScript only. |
| 2 | **A native stack from My Songs to a song**: Expo Router `Stack` with `react-native-screens`. "‹ My Songs" becomes the native back button. Undo, Redo and History go in `Stack.Toolbar`. | The push animation, the iOS edge swipe back, Android predictive back and the Liquid Glass header. People feel the missing swipe back in every session. | Hard: native, changes `App.tsx` wiring, and leaving a song must still save every word. The owner merges after a device check. |
| 3 | **Native sheets for Key & tempo and History**: Expo Router `formSheet` with detents `[0.5, 1]` and the grabber, or `@expo/ui` BottomSheet. Decide in a spike. Keep our `Sheet.tsx` for Arrange. | Platform gesture, platform spring, Liquid Glass on iOS 26, Material on Android. | Hard: native. Text fields inside sheets need a keyboard check. |
| 4 | **Native menus**: the library ☰ menu as a native `MenuView`; a long press on a song row opens a context menu with "Delete" (destructive); a long press on a version row opens "Compare". Keep the ✕ on rows until the owner says otherwise (a long press is hidden). | Every other app does it this way. A native menu has the right blur, size, haptic and accessibility. | Medium: native, but each menu is small. |
| 5 | **Native segmented control for Lyrics / Chords** (`@expo/ui/community/segmented-control`). | A native switch on iOS 26 is glass and plays its own tick. | Medium: native, one control. Check that the mode change still feels instant. |
| 6 | **Haptics map**: on Android, use `performAndroidHapticsAsync` (`Segment_Tick` for a nudge, `Confirm` for a save, `Reject` for a refused nudge, `Long_Press` for a menu). Remove our haptic from any control that becomes native. Remove `haptic.spin`. | The Android haptics feel buzzy today; native controls already tick. | Easy: one file, JavaScript only. |
| 7 | **Press feedback**: a small scale (0.97 to 0.98) on cards and buttons that we draw, on `spring.glide`, no bounce. | The same tactile feel as native buttons. | Easy. |
| 8 | **Keep**: the chord popover, the chord flight, the section bar on the keyboard, the header fold, Arrange in the page, keyboard-controller. | They are the song itself, and they already work well. Native popovers cannot point at one letter in a lyric line. | None. |

Do not do: native tabs, glass on our own cards, a second keyboard library, `@gorhom/bottom-sheet`.

Each native package (`expo-router`, `@expo/ui`) is in the Expo SDK and runs on the device. Before each is added, check its source for network code, as #57 did (`docs/decisions.md`, 2026-12-05). The hard line about hosts in `AGENTS.md` applies.

## How to calm the History sheet

The direction is correct: a version is a record, and saving one is a small moment of joy. The problem is volume. The sheet changes the theme of the whole app (dark purple), it moves all the time (two records spin forever), and every action has a big effect (bounce, burst, rigid haptic). Nothing else in the app does this, so it looks like a different app.

Do these things:

1. **Use the app's own colours.** The sheet uses `color.card` and `color.page` from `ui/theme.ts`, the same as Key & tempo and Arrange. Remove the `shop` palette. A test fails if `HistorySheet.tsx` has a hex colour.
2. **Use the app's sheet.** The same grabber, corners, scrim (0.16) and `spring.sheet` as the other sheets. Later, a native sheet (recommendation 3).
3. **Plain header.** The title "History" and a ✕, as in Key & tempo. Remove the big spinning record and the subtitle "Spin one to compare it".
4. **Save is one row.** The name field and a "Save" button on one line. Remove "PRESS A NEW RECORD" and the record icon in the button.
5. **Versions are a normal list.** Each row: a small record (28 pt, the sleeve colour from the version's id, not turning), the name, "You · 2 hours ago", and the row opens Compare. Remove the round pink play buttons. The version that matches the song now has a small "Now" tag, not a spinning record and a level meter.
6. **One small moment of joy.** When a version is saved, the new row slides in on `spring.glide` (no bounce), the small record does one half turn as it lands, and the success haptic plays one time. That is all.
7. **Reduce Motion** removes the slide and the turn.

This keeps the idea (records and sleeves), but at the volume of the rest of the app. The demo prototype shows the crate as it is today and the calm version.

## Demo prototype

`prototype/native-feel/` holds the source of a phone prototype. It runs in the design canvas viewer, the same as `prototype/looks/` (PR 87). It shows each interaction "Today" (as the code on `main` does it) and "Native" (as this document recommends), with one switch at the top:

1. Open a song and go back (state swap compared with a native push and edge swipe).
2. The library menu (our card compared with a native menu).
3. Delete a song (the ✕ compared with a long-press context menu).
4. Lyrics / Chords (our switch compared with a native segmented control).
5. Key & tempo (our sheet compared with a native sheet with detents).
6. History (the record crate compared with the calm list).

The prototype is a web page, so it can only look like the native controls. It is not the real SwiftUI or Compose control. The owner judges the real feel on a device build.

### What carries over from the demo to the app

The owner likes how the demo works (2026-12-06: "it's working pretty good. Can we just copy that"). The demo is HTML and CSS, so its code cannot go into the app as it is. Its values can. Reanimated takes the same curves (`Easing.bezier`) and durations (`withTiming`), and React Native takes the same sizes and colours.

**Copy directly** (our own views, issues #89 and #90):

| Part | Demo value | In the app |
|---|---|---|
| Calm History layout | Plain header (✕, "History"); one row with the name field (44 pt high, 14 pt corners) and a pill "Save" button; the label "Saved versions · N"; one white card with 60 pt rows: a 30 pt record (sleeve colour in the centre), name (16 pt, semibold), "You · time" (13 pt, `color.muted`), a "Now" tag (`color.chorusBg` / `color.chorusInk`) on the newest row, a chevron. | `HistorySheet.tsx`, `Vinyl.tsx`, colours from `ui/theme.ts` |
| New version slides in | 14 pt down to 0, opacity 0 to 1, 380 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)` | Reanimated entering animation, a new `motion.ts` entry |
| Record half turn on Save | −180° to 0°, 600 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`; nothing else moves | Reanimated `withTiming` on the new row's record |
| Haptics | Save: success; a nudge or a key change: selection tick; a long press: long press | `ui/haptics.ts` (#90) |
| Press feedback | Scale 0.97, 180 ms ease | `PressableScale` (#90) |
| Reduce Motion | Every animation off | `ReduceMotion.System`, as today |

**Do not copy; use the real native part** (issues #92 to #94): the push and the edge swipe, the glass header buttons, the menus, the long-press context menu, the segmented control and the sheets with a grabber. In the demo these are look-alikes drawn with CSS (`backdrop-filter` blur, our own springs). On a device, `react-native-screens`, SwiftUI and Jetpack Compose draw them, with the system's own motion, glass and haptics. They will look and feel close to the demo, and more correct. Until #93, the calm History stays in our own `Sheet.tsx`, with `color.card` in place of the glass.

The demo is the reference for these issues: a reviewer compares the app's screenshots with the demo's "Native" screens (R11).

## Proposed epic

Epic #88, `epic: feel native` (milestone: Phase 2: Editor). The issues are listed in order. Each work issue names its rubric rows.

1. `feat(history): a calm History sheet that matches the app` (#89). Rubric: R1, R2, R9, R11. JavaScript only; can go to the `preview` channel as an update.
2. `feat(ui): haptics map and press feedback` (#90). Rubric: R6, R9, R10, R11. JavaScript only.
3. `chore(spike): native sheets for Key & tempo and History` (#91). Rubric: R4, R8. formSheet compared with `@expo/ui` BottomSheet and True Sheet; a text field inside the sheet with keyboard-controller; the web build for the e2e checks. Ends in a decision and a `docs/solutions/` note.
4. `feat(nav): a native stack from My Songs to a song` (#92). Rubric: R3, R4, R7, R8. Native: new builds.
5. `feat(ui): native sheets for Key & tempo and History` (#93). Rubric: R4, R7, R8. Native.
6. `feat(ui): native menus and the Lyrics / Chords control` (#94). Rubric: R5, R6, R8. Native.
7. `chore: feel-native gate, the owner on an iPhone and an Android phone` (#95). Rubric: R9, R10.

### Success rubric

| # | Criterion (true when the epic is done) | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | The History sheet uses only the app's colours. | A unit test reads `HistorySheet.tsx` and `Vinyl.tsx` and fails on any hex or `rgb` colour outside `ui/theme.ts`. | A | 0 colours outside the theme. |
| R2 | The History sheet is calm: nothing moves when nobody touches it. | A unit test fails on `withRepeat` or `spring.bounce` in `app/src/editor/History*` and `ui/Vinyl.tsx`. An e2e screenshot at 390 × 844 and 1180 × 820 is compared with a baseline. | A, B | 0 repeating animations; the reviewer, with this rubric, says the screenshot matches the other sheets. |
| R3 | A song opens with the platform's push, and closes with the iOS edge swipe and Android predictive back. | Device steps in the PR; the e2e smoke opens and closes a song on web. | C, A | Owner: yes on iPhone and on Android. e2e: pass. |
| R4 | Key & tempo and History are native sheets with a grabber and two stops; Arrange stays in the page, with its toast on top. | Screenshots on device, and the existing Arrange e2e checks. | B, A | Reviewer: yes for each sheet. Arrange e2e: pass. |
| R5 | The library menu and the song row actions use the platform menu, and each item has an accessibility label. | The e2e smoke runs Back up, Bring songs back in, and Delete with Undo on web (fallback); device steps for the native menu. | A, C | e2e: pass. Owner: yes. |
| R6 | Every haptic goes through `ui/haptics.ts`; Android uses `performAndroidHapticsAsync`; no native control plays our haptic too. | A unit test with a mocked `expo-haptics` checks the call for each named haptic on each platform; a static check fails on `expo-haptics` imported outside `ui/haptics.ts`. | A | 100 % of the map checked; 0 imports outside the file. |
| R7 | No words are lost through the new navigation: back, the edge swipe, predictive back and a sheet closed by a drag all save first. | The existing autosave e2e checks, plus new ones that leave the song by each way on web, then reload and read the words. | A | 0 lost words in every case. |
| R8 | The new packages add no host. | The source check for network code is in the PR; the request recorder (#71) when it exists. | A, B | 0 new hosts. |
| R9 | The owner says the app feels native and History fits. | The owner uses the `preview` build with the test list from this rubric. | C | Owner: yes. |
| R10 | Reduce Motion and Reduce Transparency are respected. | Unit checks that every new animation uses `ReduceMotion.System`; device steps with both settings on. | A, C | 0 animations without it; owner: yes. |
| R11 | The calm History sheet and the press feedback match the demo's values ("What carries over from the demo"). | A unit test checks the History motion entries in `ui/motion.ts` (380 ms slide, 600 ms half turn, the curve) and the press scale; a reviewer compares screenshots at 390 × 844 with the demo's "Native" History. | A, B | Values equal; reviewer, with this rubric: yes. |

Gate: issue 7 passes when every row passes.

## Sources

- [Expo Router SDK 58: even more native](https://expo.dev/blog/expo-router-sdk-58-even-more-native) (2026-11-30)
- [Native tabs](https://docs.expo.dev/router/advanced/native-tabs/)
- [Expo UI is stable, SDK 56](https://expo.dev/blog/expo-ui-stable-sdk-56) (2026-05-26)
- [Expo UI SwiftUI components, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/ui/swift-ui/)
- [Expo UI BottomSheet drop-in, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/ui/drop-in-replacements/bottomsheet/)
- [Expo UI Menu drop-in, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/ui/drop-in-replacements/menu/)
- [How to create Apple Maps style liquid glass sheets](https://expo.dev/blog/how-to-create-apple-maps-style-liquid-glass-sheets) (2025-11-25)
- [Expo's building-native-ui guidance](https://tessl.io/registry/skills/github/expo/skills/building-native-ui)
- [Expo Glass Effect, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/)
- [Expo Haptics, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/haptics/)
- [Keyboard controller in SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/keyboard-controller/)
- [react-native-screens 4.27.0](https://swmansion.com/changelog/react-native-screens-4-27-0/) (2026-08-07)
- [True Sheet blog](https://sheet.lodev09.com/blog) (4.0, 2026-10-28)
- [React Native, and "the native feel" (Bluesky)](https://whtwnd.com/samuel.bsky.team/3l777nhz4h32w)
- [Building a native-first social platform with Expo (udictio)](https://expo.dev/blog/building-a-native-first-social-platform-with-expo)
- [Expo App Awards 2026 winners](https://expo.dev/blog/expo-app-awards-2026-winners)
- [Android haptics principles](https://developer.android.com/develop/ui/views/haptics/haptics-principles)
