---
title: iCloud Drive backup with react-native-cloud-storage (spike #9, part 1)
module: app
date: 2026-12-23
problem_type: spike
component: backup
severity: high
tags: [icloud, backup, react-native-cloud-storage, native-change, capabilities, launch]
---

## Question

Can `react-native-cloud-storage` carry version 1's automatic backup on iPhone and iPad, in our Expo SDK 58 app, into a hidden app folder in the songwriter's own iCloud Drive? What must the owner do, and what does a device test have to show?

Scope changed on 2026-12-18. The owner: "We should def have the iCloud backups" and "Google cloud we can work on but I don't want to hold up the app in that." So this part covers iCloud only. Google Drive (the sign-in method, the scopes, OAuth verification) is part 2, after launch.

## Answer (from the code; the device test is still to do)

**Keep `react-native-cloud-storage`**, version 3.3.0 (npm, 2026-10-23). Read from the published package on 2026-12-23:

- It is a TurboModule (codegen), so it works on React Native's New Architecture (RN 0.88 has only the New Architecture). Peer dependencies: `expo >=48`, `react-native >=0.76`.
- It has an Expo config plugin (`app.plugin.js`). The plugin adds the iCloud entitlements (`icloud-container-identifiers`, `icloud-services: CloudDocuments`, `ubiquity-container-identifiers`, environment `Production`) and `NSUbiquitousContainers` to `Info.plist`. The container id defaults to `iCloud.<ios.bundleIdentifier>`. Android needs no config: the iCloud provider does not exist there.
- **The hidden app folder** is the scope `CloudStorageScope.AppData` (`app_data`): the root of the app's iCloud container (`url(forUbiquityContainerIdentifier: nil)`). The Files app shows only the `Documents` folder of a container, and only when the container is public. We never write to `Documents`, so nothing shows in Files. This matches the default on #3 ("the hidden app folder").
- **Complete listings.** `listFiles` joins the local folder with an `NSMetadataQuery` of the container. So a file that another device wrote, and that this device has not downloaded yet, is in the list. Placeholder files (`.name.icloud`) are hidden behind their real names.
- **Safe reads and writes.** Reads and writes go through `NSFileCoordinator`. A read of a file that is not downloaded yet waits for the download. `triggerSync` starts a download (`startDownloadingUbiquitousItem`).
- **Availability.** `isCloudAvailable()` is `ubiquityIdentityToken != nil`: false when the user is signed out of iCloud or has turned off iCloud Drive for the app. The library also has an availability listener, so the status line (#15) can change when the user signs in.
- API (the parts we need): `writeFile(path, text)`, `readFile(path)`, `readdir(path)`, `exists(path)`, `stat(path)`, `unlink(path)`, `mkdir(path)`, `triggerSync(path)`, `isCloudAvailable()`, all with `scope: AppData`.

Fallback, if the device test fails: a small local Expo module (Swift) with the same five calls over `FileManager`, `NSFileCoordinator` and `NSMetadataQuery`. About 200 lines. The port below keeps the rest of the app the same either way.

Not used: the library's iCloud key-value store (`enableKeyValueStorage` stays off) and its Google Drive provider (part 2).

## The two test apps

Each app variant has its own bundle id, so the plugin gives each its own container:

| App | Bundle id | iCloud container |
|---|---|---|
| Verses & Vinyl (`main`, and the store app) | `app.versesandvinyl` | `iCloud.app.versesandvinyl` |
| V&V Preview (`preview`) | `app.versesandvinyl.preview` | `iCloud.app.versesandvinyl.preview` |

So a preview build can never write over the backup of the owner's real songs. The store app and the `main` test app share one container, because they are the same app id. That is correct: the owner's songs carry over to the store app.

## Owner steps (replaces the iCloud part of #6)

No manual steps in the Apple Developer portal are needed. EAS Build registers an iCloud container and assigns it to the App ID itself ("capability syncing"), but only with an Apple sign-in, which a cloud session does not have.

1. Merge the native PR (part 2 of this spike), when it is ready.
2. On the Mac, in `app/`, run `eas build --profile preview --platform ios`. Sign in to Apple when it asks. EAS adds the iCloud capability and the container `iCloud.app.versesandvinyl.preview`, and makes a new provisioning profile.
3. Run `eas build --profile main --platform ios` the same way (container `iCloud.app.versesandvinyl`).
4. Install both builds, and do the device checklist below.

If capability syncing fails, make the containers by hand: Apple Developer → Identifiers → iCloud Containers → "+", then edit each App ID, turn on iCloud, and assign its container. Then build again.

## The port (for #14 and #16)

The backup code talks to a small async port, not to the library, so the retry queue and restore rules are pure and tested with a fake:

```ts
export interface CloudFolder {
  available(): Promise<boolean>;
  write(path: string, text: string): Promise<void>; // creates or replaces
  read(path: string): Promise<string | null>;       // null when missing
  list(dir: string): Promise<string[]>;             // names, including files not downloaded yet
  remove(path: string): Promise<void>;              // no-op when missing
  onAvailability(listener: (available: boolean) => void): () => void;
}
```

- `app/src/backup/icloudFolder.ts`: the adapter over `react-native-cloud-storage` with `scope: AppData`.
- `app/src/backup/memoryFolder.ts`: a fake for tests that can fail any call, go offline, or delay a file "from another device".
- On Android (until Google Drive) and on the web export, `available()` is false and the status line says backup is off. Nothing is sent.
- The cloud layout mirrors the local store (`songs/<id>.json`, the library index, tombstones), as in `docs/concept-v0.3.md`, "Storage and sync".

## Device checklist (owner, after the builds)

Use the hidden "iCloud test" screen in the test builds (part 2 adds it; never in the store build).

- [ ] iPhone, V&V Preview: tap Check. Pass: "iCloud is available".
- [ ] iPhone: tap Write test file, then List, then Read. Pass: the list shows `test/<time>.json`, and Read shows the same text.
- [ ] iPad, signed in to the same Apple Account: tap List. Pass: the iPhone's file shows. Write down how many seconds it took.
- [ ] iPad: tap Read on that file. Pass: the same text.
- [ ] iPhone: tap Delete. Then on the iPad, tap List. Pass: the file is gone (write down the time).
- [ ] Files app → iCloud Drive. Pass: no Verses & Vinyl folder with song files shows.
- [ ] Settings → [your name] → iCloud → turn off iCloud Drive for V&V Preview. Open the app and tap Check. Pass: "iCloud is not available", and the app does not crash.
- [ ] Turn it on again, and tap Check. Pass: "iCloud is available" (and the screen changes without a restart, if the listener works).

## Risks

- **The library is maintained by one company (Kuatsu)**, with releases every few months. The port keeps a switch to the fallback cheap.
- **iCloud sync times vary** (seconds to minutes, slower on Low Power Mode). The design already treats the local store as the main copy, so a slow sync never blocks writing.
- **Container environment.** The plugin sets `Production`. That is correct for internal-distribution and store builds. A development client build from Xcode would need `Development`; we do not use one.
- **A new capability needs Apple sign-in** (above). Until the owner's two builds exist, the update check on any PR that adds the library fails with "Native change: build first". So the native PR opens only when the owner can build, to keep the preview channel free.

## Sources

- react-native-cloud-storage docs: https://react-native-cloud-storage.oss.kuatsu.de/docs
- Package 3.3.0, read on 2026-12-23: `src/expo-plugin/ios.ts`, `ios/Utils/ICloudDriveUtils.swift`, `ios/Utils/FileUtils.swift`, `src/types/main.ts`.
- Expo, iOS capabilities (iCloud containers are registered automatically with Apple cookie sign-in, run locally): https://docs.expo.dev/build-reference/ios-capabilities/
