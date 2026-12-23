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

1. When part 2 is ready, paste the one command in the next section on the Mac, and sign in to Apple once. EAS makes both containers and new profiles, and builds both apps.
2. Install both builds, and do the device checklist below.

If capability syncing fails, make the containers by hand: Apple Developer → Identifiers → iCloud Containers → "+", then edit each App ID, turn on iCloud, and assign its container. Then build again.

## Can the builds run without the owner's Mac? (checked 2026-12-23)

Checked only: no build started and no credential changed.

- **What EAS can do with no person:** a cloud build (`--non-interactive`) uses the credentials that EAS already holds. It can sync a capability (turn on iCloud for an App ID) only with an Apple session or an App Store Connect API key that can manage identifiers and profiles.
- **What it cannot do with an API key:** Expo's docs, "iOS capabilities": iCloud containers "can all be automatically registered and assigned to your app. These assignments require Apple cookies authentication (running locally) as the official App Store Connect API does not support these operations." So making the container and assigning it to the App ID needs a person signed in to Apple at least once.
- **What the account has now:** one App Store Connect API key in EAS, `[Expo] EAS Submit …`, role App Manager. EAS made it for `eas submit`. EAS does not use it for build credentials, and the role cannot manage certificates, identifiers and profiles.
- **The provisioning profiles must change too.** The current internal profiles do not have the iCloud entitlement. After iCloud is on, EAS must make new ones, which a non-interactive cloud build cannot do without Apple access.

**The smallest one-time step for the owner:** one paste in Terminal on the Mac, in `app/`, with one Apple sign-in:

```sh
eas build --profile preview --platform ios && eas build --profile main --platform ios
```

EAS then makes both containers, assigns them, turns on iCloud for both App IDs and makes new profiles. The builds run on EAS's servers, not on the Mac. After that, every later build and update runs from the cloud with no step by the owner, until another new capability.

**A browser-only path (no Mac, more clicks):** in the Apple Developer site, make both containers and assign each to its App ID (Identifiers → iCloud Containers → "+"; then each App ID → iCloud → Configure). Then the owner must still delete the two old internal profiles in the Expo website (Project → Credentials → iOS), and a session's next cloud build will try to make new ones; that build fails without Apple access unless an App Store Connect API key with the Admin role is stored in EAS (an owner secret: `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID`, `EXPO_APPLE_TEAM_ID`). This is more work for the owner once, but it lets sessions handle later capability changes. Recommended only if more new capabilities come (for example push or in-app purchase changes).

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
