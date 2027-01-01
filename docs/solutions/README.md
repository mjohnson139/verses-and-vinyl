# Documented solutions

Durable investigations, one solved problem per document, organized by category (`build-issues/`, `integration-issues/`, `logic-errors/`, `performance-issues/`, `spikes/`, ...) with YAML `module`, `tags` and `problem_type` for searching. Read the relevant ones before working in an area. Capture rules: [dev process](../../.github/dev-process.md#capture-and-reuse-learnings-compound-engineering).

| Work area | Learning |
| --- | --- |
| Local store: JSON files or SQLite, crash-safe writes, library index | [Spike #8: one JSON file per song with an index; temp-then-swap writes with launch recovery](spikes/local-store-json-files-vs-sqlite.md) |
| Line editor keys: Enter, Backspace at the start, paste, caret and focus | [Enter, Backspace at the start and paste in a one-field-per-line editor](ui-patterns/line-editor-keys-in-react-native.md) |
| Chords over wrapped lyric lines: positions, taps, Lyrics and Chords mode | [Spike #33: measure a `Text` copy of the line with `onTextLayout`; taps from measured letter edges](spikes/chords-over-wrapped-lyrics.md) |
| Exit animations and sheets: Reanimated layout animations, Modal vs in-page sheets, the web build | [Nested exits play when a screen unmounts (`skipExiting`); a Modal sheet swallows taps for its whole exit (`inline`); entering and glide on the web build](ui-patterns/exit-animations-and-sheets.md) |
| A popover with no scrim: tap outside, anchor to a letter, grow from the arrow | [A disabled `Pressable` disables every field under it on web; use responder props on a `View`; anchors from `measureInWindow`](ui-patterns/popover-tap-outside-and-anchors.md) |
| An animated style that does not update on web | [Read each shared value inside the `useAnimatedStyle` callback, not through a helper worklet](ui-patterns/reanimated-style-reads-its-own-shared-values.md) |
| Chord pills on letters side by side: overlap, `spreadSpots`, pill width | [Pills overlapped as a known spike limit; `spreadSpots` moves a pill right to clear the one before; e2e at phone and tablet widths](ui-patterns/chord-pills-overlap-on-adjacent-letters.md) |
| Sheets on small phones: height, text fields, viewport checks | [The History sheet was cramped and cut its placeholder; test every control at 320 x 568, phone and tablet](ui-patterns/history-sheet-room-on-small-phones.md) |
| Editor header, keyboard and sheets on a real phone | [The header fold, the keyboard and the sheets can be judged on a device only; what to ask the owner to check](ui-patterns/keyboard-and-header-on-a-real-phone.md) |
| Screen colours and fonts outside the theme | [A screen with its own palette sticks out; use `ui/theme.ts` unless the owner approves a separate look](ui-patterns/one-look-for-every-screen.md) |
| Print and PDF: chord-sheet layout, font, page size, long lines | [Spike #20: `expo-print` with an HTML sheet in a system monospace font; printer default page; wrap at 72 columns](spikes/print-and-pdf-with-expo-print.md) |
| Native feel: navigation, sheets, menus, haptics, Liquid Glass; calming the History sheet | [Research, Dec 2026: native frame (Expo Router stack, form sheets, Expo UI menus), our own design for the song; a proposed epic with a rubric](spikes/native-navigation-and-input.md) |
| AI music: demos, stems and mixes from a song | [Research, Dec 2026: Lyria 3.5 for demos, ElevenLabs stem separation, mix on the device; a proposed epic with a rubric](spikes/ai-music-demos-and-stems.md) |
| Suno demos: MCP server, sign-in, playback, cost and terms | [Research, Dec 2026: the app can possibly call Suno's MCP server directly; test terms and sign-in first; the fallback is copy and import](spikes/suno-mcp-demos.md) |
| Installing Expo packages in a cloud session | [`npx expo install` fails behind the agent proxy; use `EXPO_OFFLINE=1`](build-issues/expo-install-offline-in-cloud-sessions.md) |
| EAS iOS builds: wrong app, share extension credentials, runtime version | [A leftover `app/ios` signs the other variant; extension credentials need one interactive build; a Mac build's fingerprint can differ from a clean checkout's](build-issues/eas-ios-builds-wrong-app-credentials-runtime.md) |
| No iOS cloud builds left on the EAS plan: test a native PR on devices | [Build on the Mac with `--local` and `eas upload`; the CI check finds the uploaded build (since 2026-12-11), so JS fixes publish on their own](build-issues/test-a-native-change-without-cloud-ios-builds.md) |
| My Songs views and fields that only the index holds (`createdAt`, New) | [A new song was not in New until a restart: the list in memory did not get the store's `createdAt`; test views from a song made in the app](logic-errors/a-new-song-needs-its-made-time-in-the-list.md) |
| Merging a PR that the owner must test on a device | [Keep it on its branch, publish the branch to V&V Preview, merge after the owner's pass, also with permission to merge](workflow-issues/merge-device-tested-work-after-the-owner-passes-it.md) |
| Text formats: ChordPro import and export, round-trip tests, slow patterns | [400 random songs passed but `{oh yeah}` and `Am G` were lost; put the format's special characters in the random input](logic-errors/text-round-trip-needs-tricky-words.md) |
| Chords and words apart on iOS, `TextInput` with a `lineHeight` | [iOS centres a `Text` in its line height but not a `TextInput`; `LineField` moves up by the difference](ui-patterns/ios-text-input-line-height-sits-low.md) |

[Engineering notes](../engineering-notes.md) is the current architecture map; this index points to reasoning and evidence.
