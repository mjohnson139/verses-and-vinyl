# Diff-triggered checklist

Checks that came from real misses. Each line has a **trigger** that you can read from a diff, the **check** to run when it matches, and the **source** (the bug, PR or investigation it came from). The reviewer and the orchestrator run only the lines whose trigger matches the diff. Rule 9 in `.github/dev-process.md`, "Verification and success rubrics", says when to add a line: after a missed bug is fixed, run `ce-compound`, then add the line here with a link to its `docs/solutions/` document. Remove a line when its cause is gone.

| Trigger in the diff | Check | Source |
|---|---|---|
| `app/app.json`, `app/app.config.ts`, a native dependency, a config plugin or a `package.json` script changes | Make a `preview` build before the update job can pass; after merge, a `main` build. Check each build's `appIdentifier` and `runtime.version` with `eas build:view <id> --json` | `.github/dev-process.md` step 9; [EAS iOS builds](../solutions/build-issues/eas-ios-builds-wrong-app-credentials-runtime.md) |
| An `app/ios` or `app/android` folder is present | Delete it before an EAS build: a leftover native folder signs the other app variant | [EAS iOS builds](../solutions/build-issues/eas-ios-builds-wrong-app-credentials-runtime.md), PR #53 |
| A package is added in `app/` | It was added with `npx expo install` (`EXPO_OFFLINE=1` in a cloud session), and the PR says why it is needed and what native code it adds | [expo install offline](../solutions/build-issues/expo-install-offline-in-cloud-sessions.md) |
| Code that writes a song file, the library index or a backup changes | A test proves a crash mid-write leaves the old or the new song, never a half song | [Spike #8](../solutions/spikes/local-store-json-files-vs-sqlite.md); hard line "Losing a songwriter's words" |
| A change to how chords are positioned over lyric lines | Test wrapped lines at phone and tablet widths | [Spike #33](../solutions/spikes/chords-over-wrapped-lyrics.md) |
| A new `fetch`, URL or SDK that can reach the network | The host is allowed by "Hard lines"; e2e shows no other host | `.github/dev-process.md`, "Hard lines" |
| An e2e assertion that something is absent (`toHaveCount(0)`, `not.toBeVisible()`) straight after the action that opens its container | Assert the container is visible first, then the absence; otherwise it passes before the container mounts (on CI's slower runner) | `chords › build your own chord`: stale since #80, passed on CI by racing the popover, failed in a faster sandbox (#30) |
