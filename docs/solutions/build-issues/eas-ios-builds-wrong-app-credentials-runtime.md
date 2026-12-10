---
title: "EAS iOS builds: the wrong app, the share extension's credentials, and a runtime version that doesn't match"
module: app
date: 2026-12-03
last_updated: 2026-12-10
problem_type: build_error
component: tooling
severity: high
tags: [eas, eas-build, ios, native-folders, fingerprint, runtime-version, share-extension, credentials]
symptoms:
  - "A preview build installs over Verses & Vinyl (or a main build over V&V Preview): same icon colour, songs from the other app"
  - "EAS prebuild on the builder stops with \"app/ios is for org.name.VVPreview, but this build is app.versesandvinyl.preview\""
  - "eas build --platform ios --non-interactive fails on the share extension's provisioning profile"
  - "A build made on the owner's Mac has a runtime version that matches no other build of that profile, so updates never reach it"
root_cause: a leftover native folder decides the bundle id EAS signs for; the extension's credentials only come from an interactive build; and a fingerprint taken from a checkout that is not clean differs from a clean checkout's
resolution_type: guard
---

# EAS iOS builds: the wrong app, the share extension's credentials, and a runtime version that doesn't match

Four things went wrong while getting #49's share extension onto both test apps (#50, #52, PR #53). Each one cost a build or two.

## 1. A leftover `app/ios` builds the other app

### Symptom

The owner ran `eas build --profile preview --platform ios` on their Mac. The app that installed had Verses & Vinyl's icon colour and replaced the main app (builds 8f150106 and 4849b29b). `eas build:view` showed `appIdentifier: app.versesandvinyl` on a `preview` build.

### Cause

When `app/ios` (or `app/android`) exists, from a local `expo prebuild` or `expo run:ios`, the EAS CLI reads the bundle id from `app/ios/*.xcodeproj/project.pbxproj` instead of from the app config. Meanwhile the build server still names the app and picks its channel from the profile's `APP_VARIANT`. A folder generated for one variant therefore signs a build of the other. The second wrong build also came from an old branch checked out on the Mac.

### Fix

- Delete the generated folders (`rm -rf app/ios app/android`), pull `main`, and build again. The folders are never committed, so deleting them is always safe.
- `checkNativeFolders` in `app/app.config.ts` now refuses to go on when a native folder's id doesn't match the variant: "app/ios is for X, but this build is Y. Delete app/ios (it is generated) and run the command again." It reads the pbxproj (`xcodeBundleIds`, ignoring `.ShareExtension`) and `android/app/build.gradle` (`gradleApplicationId`). It's tested in `app/src/build/__tests__/appConfig.test.ts`.

## 2. The guard broke EAS's own prebuild

### Symptom

The first preview build after the guard (74c4b299) failed on the builder. EAS runs prebuild from a template whose bundle id is `org.name.VVPreview` until prebuild rewrites it, so the guard tripped.

### Fix

The guard only protects the CLI step that reads the id. It must stay out of the way of prebuild itself:

```ts
export function shouldCheckNativeFolders(env, argv): boolean {
  if (env.EAS_BUILD) return false;                                     // on EAS's builder
  return !argv.some((a) => a === 'prebuild' || a.startsWith('run:'));  // prebuild writes the folder
}
```

The rebuild (bacd7ae7) was the right app. **Lesson:** a check that runs on every app-config load also runs on the build server and inside prebuild. Test those paths (`shouldCheckNativeFolders` cases in `appConfig.test.ts`) before spending a build on it.

## 3. The share extension's credentials need one interactive build

### Symptom

From a cloud session, `EXPO_TOKEN=proxy-injected eas build --profile <p> --platform ios --non-interactive` failed: EAS can't create a provisioning profile for the new extension target (`app.versesandvinyl.ShareExtension`, App Group `group.app.versesandvinyl`, and the `.preview` pair) without signing in to Apple.

### Fix

The owner runs the first iOS build of each profile interactively on their Mac, signed in to Apple: `eas build --profile <p> --platform ios`, with no `--non-interactive`. EAS stores the extension's profile and the App Group. After that, a cloud session can build that profile non-interactively. The `main` cloud build afc74afe worked that way once the owner's Mac build had stored the credentials. A new extension, App Group or capability starts this over.

## 4. A build from the owner's Mac came out with a different runtime version

### Symptom

The owner's `main` iOS build (27d0e94b, commit 547148e, `app.versesandvinyl`) had runtime version `fadb41eb…`. On a clean checkout of the same commit, `APP_VARIANT=main npx expo-updates runtimeversion:resolve --platform ios` gives `006ad0a7…`, and so does CI's `check-runtime-version.sh`. Updates published to `main` would never reach that build, and the update job's iOS check for `main` compares against the latest finished build, so it would fail.

### Cause

The `fingerprint` policy hashes the files on the machine that runs `eas build`: `node_modules` package versions, the app config, `package.json` scripts, any native folder. Something on the Mac differed from a clean checkout. The exact source wasn't pinned down. Likely candidates are a different `npm install` result, a leftover folder in `app/`, or uncommitted changes.

**Update, 2026-12-10:** the Mac itself is not the cause. For PR #74, the owner made a local `preview` build on the Mac from a clean checkout (`git status` clean, `npm ci` at the root, no `app/ios`). Its runtime version, `a8c3c089…`, was the same as `runtimeversion:resolve` in a cloud session, and the build loaded an update published from the cloud session ([solution](test-a-native-change-without-cloud-ios-builds.md)). So the difference in 27d0e94b most likely came from the checkout, not from the machine.

### Fix

Rebuild from a clean checkout. Once the credentials existed (point 3), a cloud session did it: `EXPO_TOKEN=proxy-injected eas build --profile main --platform ios --non-interactive --no-wait` from `main`. The result, afc74afe, had runtime `006ad0a7…`, matching main.

To find the difference on the Mac, run `APP_VARIANT=<variant> npx expo-updates runtimeversion:resolve --platform ios` there and on a clean checkout, then diff the `fingerprintSources` lists.

## Watch for

- After any build, check `appIdentifier` and `runtime.version` in `eas build:view <id> --json` against the profile and `runtimeversion:resolve` before telling the owner to install it.
- Prefer cloud-session builds. Use a Mac build for the one interactive credentials step, or when the EAS plan has no cloud builds left ([solution](test-a-native-change-without-cloud-ios-builds.md)). A Mac build from a clean checkout gets the same runtime version as the cloud. Check it with `runtimeversion:resolve` before you rely on updates.
- On the Mac: `rm -rf app/ios app/android`, `git status` clean, on `main`, `npm ci` at the root, then build.
- Any new check in `app.config.ts` runs everywhere the config loads: the CLI, EAS's builder, prebuild, Metro and the tests.
