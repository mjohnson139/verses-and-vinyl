# Documented solutions

Durable investigations, one solved problem per document, organized by category (`build-issues/`, `integration-issues/`, `logic-errors/`, `performance-issues/`, `spikes/`, ...) with YAML `module`, `tags` and `problem_type` for searching. Read the relevant ones before working in an area. Capture rules: [dev process](../../.github/dev-process.md#capture-and-reuse-learnings-compound-engineering).

| Work area | Learning |
| --- | --- |
| Local store: JSON files or SQLite, crash-safe writes, library index | [Spike #8: one JSON file per song with an index; temp-then-swap writes with launch recovery](spikes/local-store-json-files-vs-sqlite.md) |
| Line editor keys: Enter, Backspace at the start, paste, caret and focus | [Enter, Backspace at the start and paste in a one-field-per-line editor](ui-patterns/line-editor-keys-in-react-native.md) |
| Chords over wrapped lyric lines: positions, taps, Lyrics and Chords mode | [Spike #33: measure a `Text` copy of the line with `onTextLayout`; taps from measured letter edges](spikes/chords-over-wrapped-lyrics.md) |
| Exit animations and sheets: Reanimated layout animations, Modal vs in-page sheets, the web build | [Nested exits play when a screen unmounts (`skipExiting`); a Modal sheet swallows taps for its whole exit (`inline`); entering and glide on the web build](ui-patterns/exit-animations-and-sheets.md) |
| A popover with no scrim: tap outside, anchor to a letter, grow from the arrow | [A disabled `Pressable` disables every field under it on web; use responder props on a `View`; anchors from `measureInWindow`](ui-patterns/popover-tap-outside-and-anchors.md) |
| Native feel: navigation, sheets, menus, haptics, Liquid Glass; calming the History sheet | [Research, Dec 2026: native frame (Expo Router stack, form sheets, Expo UI menus), our own design for the song; a proposed epic with a rubric](spikes/native-navigation-and-input.md) |
| Installing Expo packages in a cloud session | [`npx expo install` fails behind the agent proxy; use `EXPO_OFFLINE=1`](build-issues/expo-install-offline-in-cloud-sessions.md) |
| EAS iOS builds: wrong app, share extension credentials, runtime version | [A leftover `app/ios` signs the other variant; extension credentials need one interactive build; a Mac build's fingerprint can differ from a clean checkout's](build-issues/eas-ios-builds-wrong-app-credentials-runtime.md) |

[Engineering notes](../engineering-notes.md) is the current architecture map; this index points to reasoning and evidence.
