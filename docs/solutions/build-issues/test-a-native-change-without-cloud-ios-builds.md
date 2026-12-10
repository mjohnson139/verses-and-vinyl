---
title: "Test a native change when the EAS plan has no iOS cloud builds left"
module: app
date: 2026-12-10
problem_type: workflow_issue
component: tooling
severity: medium
tags: [eas, eas-build, eas-upload, eas-update, ios, local-build, quota, runtime-version, preview]
applies_when:
  - "eas build for iOS stops with: This account has used its iOS builds from the Free plan this month"
  - "A PR adds a native package and the owner wants to test it on an iPhone or iPad before the limit resets"
  - "The publish job fails with Native change: build preview for ios first, and no cloud iOS build is possible"
---

# Test a native change when the EAS plan has no iOS cloud builds left

## Context

PR #74 adds `expo-print`, a native package. That gives it a new `fingerprint` runtime version, so the `preview` publish job failed until a matching `preview` build existed. On 2026-12-09, `EXPO_TOKEN=proxy-injected eas build --profile preview --platform all --non-interactive --no-wait` from a cloud session started the Android build, but the iOS build failed:

```
This account has used its iOS builds from the Free plan this month, which will reset in 22 days (on Fri Jan 01 2027).
    Error: build command failed.
```

With `--platform all`, the Android build still starts. Check `eas build:list` to see which half started. Android cloud builds were still available.

The owner then made the iOS build on their Mac and installed it with `eas upload`. The owner tested the fix, but the CI check did not pass.

## Guidance

**1. Build on the owner's Mac.** A local build does not use the plan's cloud builds. Use a clean checkout, because leftover native folders and local changes cause the wrong app or a wrong runtime version (see [EAS iOS builds](eas-ios-builds-wrong-app-credentials-runtime.md), points 1 and 4):

```
git checkout <PR head>          # clean tree
npm ci                          # at the repo root
cd app && rm -rf ios android
APP_VARIANT=preview npx expo-updates runtimeversion:resolve --platform ios   # note runtimeVersion
APP_VARIANT=preview eas build --profile preview --platform ios --local --output ./vv-preview.ipa
eas upload -p ios --build-path ./vv-preview.ipa --fingerprint <runtimeVersion>
```

`eas upload` gives an install link that works on the devices registered for ad hoc builds.

**2. Do not expect the CI check to pass.** `eas upload` records an iOS build with no build profile, no runtime version, no channel and no commit. `.github/scripts/check-runtime-version.sh` asks `eas build:list --build-profile preview --status finished` for the latest build's `runtime.version`, so the uploaded build is invisible to it. The `publish` job still fails, and CI publishes no update for the PR.

**3. Publish JavaScript fixes to `preview` by hand.** The local build loads over-the-air updates when its runtime version matches. A session can publish (`.github/dev-process.md`, "Sessions can publish to `preview` by hand"):

```
cd app
APP_VARIANT=preview npx expo-updates runtimeversion:resolve --platform ios   # must equal the local build's
EXPO_TOKEN=proxy-injected npm run update:preview -- --platform ios --message "PR #<n>: <title> (<sha>)"
```

`--platform ios` keeps the update off Android, where no build has this runtime version.

**4. The PR can merge only after a cloud build.** Before the merge, make a cloud `preview` build for each platform. After the merge, make a cloud `main` build. Do this when the limit resets or after a plan upgrade. Until then, the `publish` jobs for that PR and for `main` stay red.

## Why This Matters

- Without step 1, a native PR waits for weeks with no device test.
- Without step 2, a session spends time on `eas upload` or on a check re-run in the hope that the check will pass. It will not.
- Without the runtime check in step 3, an update can go to a channel where no installed app can load it.

## When to Apply

- Only for a native change. A JavaScript-only PR keeps the runtime version, so CI publishes to `preview` as usual.
- iOS only. Use a cloud build for Android while Android builds are available. Note that a new Android `preview` build with the PR's runtime version also stops other PRs from publishing Android updates until that PR merges.

## Examples

PR #74, 2026-12-09 to 2026-12-10:

- The owner made local build `aef3c356` from the PR head. It had runtime `a8c3c089…`. `eas build:list --build-profile preview` still returned the older cloud build `24580ea9` (runtime `e93143d4…`).
- The local build log showed the runtime version as `file:fingerprint`, not the hash. This did not matter: the installed app loaded the update.
- The fix for the iOS print margins (commit `cd1b95a`) was published with `npm run update:preview -- --platform ios` as update group `9f14f4dd-2966-48fb-a8be-b231196c00c3`. On the iPhone, the footer showed `cd1b95a`, and the print preview had the margins.
- Point 4 of the [EAS iOS builds](eas-ios-builds-wrong-app-credentials-runtime.md) learning says a Mac build once had another runtime version. This time, a Mac build from a clean checkout (`npm ci`, no `app/ios`) had the same runtime version as `runtimeversion:resolve` in the cloud session.
