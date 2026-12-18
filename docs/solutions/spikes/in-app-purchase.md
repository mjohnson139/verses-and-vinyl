---
title: A one-time Pro unlock with no server, with expo-iap (spike #194)
module: app
date: 2026-12-18
problem_type: spike
component: pro
severity: medium
tags: [iap, storekit, play-billing, expo-iap, pro, privacy, native-change]
---

## Question

Which module does a one-time, non-consumable purchase ("Verses & Vinyl Pro") on the App Store and Google Play, with Expo SDK 58, with no server of ours? How does the app know Pro is on when the phone is offline, and how does Restore work?

Owner decision, 2026-12-18: free, with a one-time Pro unlock ($9.99) (`docs/decisions.md`; `docs/launch/business-model.md`).

## Answer

Use **`expo-iap`** (6.7.x, checked on npm 2026-12-18).

- It is an Expo module (`npx expo install expo-iap`) with a config plugin. Version 6.7.4 is built and tested against `expo ^58.1.0`, the SDK in `app/package.json`.
- iOS: StoreKit 2 (through `openiap-apple`). Android: Play Billing 9.1 (through `openiap-google`). One API for both.
- One-time products: `fetchProducts({ skus: ['pro'], type: 'in-app' })`, `requestPurchase`, then `finishTransaction({ purchase, isConsumable: false })`. Google needs the acknowledgement that `finishTransaction` sends, or it refunds the purchase after 3 days.
- Restore: there is no separate restore call. `getAvailablePurchases()` returns the non-consumables the store account owns (StoreKit 2 `Transaction.currentEntitlements` on iOS). The Restore button calls it.
- No server: StoreKit 2 signs and verifies transactions on the device. `expo-iap` has a `confirmOnDeviceIOS` helper "for an app with neither a backend nor IAPKit". On Android, Play Billing returns only purchases that Google has confirmed for the signed-in account.

Rejected: `react-native-iap` (same author, same core; needs `react-native-nitro-modules` and is not an Expo module), RevenueCat (a third-party server and SDK: breaks the hard lines), the old `expo-in-app-purchases` (removed years ago).

## The hard line: no other host

`expo-iap` can verify purchases on a hosted service, **IAPKit** (`kit.openiap.dev`). It is off unless the app gives it a key: the config plugin adds `iapkitApiKey` only when the option is set, and the IAPKit calls need that key.

Rules for #195:

1. Never set `iapkitApiKey`, and never call `verifyPurchaseWithProvider` or `confirmWithIapkit`. A unit test reads `app.config.ts` output and fails if `iapkitApiKey` is present.
2. A lint rule (or a grep in `verify`) fails on imports of `verifyPurchaseWithProvider`, `confirmWithIapkit` or `kit-api`.
3. The app talks only to the OS store frameworks (StoreKit, Play Billing). Apple and Google run the payment. We get no personal data. `PRIVACY.md` says so.

## Offline and the entitlement

- The `pro` state lives in a small store on the device: `{ pro: boolean, source: 'purchase' | 'founder', checkedAt }`.
- At launch and on foreground, the app asks the store (`getAvailablePurchases`). If the store answers, it sets `pro` from the answer. If the store does not answer (offline, error), the app keeps the last known state. A songwriter on a plane keeps Pro.
- A refund or a revoke turns `pro` off at the next answer from the store. That is enough; we accept the small risk of a pirated build (it is an open-source app).
- **Founders** (owner default): when the first Pro build runs and finds songs created before its release date, it sets `pro: true, source: 'founder'`, and never turns it off.
- The `pro` state is not in the zip backup or the cloud backup: a restore on a new device asks the store (Restore).

## Pure logic first (tier A)

Put the decision in one pure function with a fake store, before any native code:

```ts
nextEntitlement(prev, storeAnswer | 'unavailable', { firstSongAt, proReleasedAt }) → Entitlement
```

Cases to test: first run with old songs (founder), first run with no songs (free), purchase, restore on a new device, offline keeps the state, refund turns purchase-Pro off, refund never turns founder-Pro off, a pending purchase (Ask to Buy, Play pending) stays free until it completes.

## Testing on devices

- iOS: a StoreKit configuration file (`Pro.storekit`) for the simulator, then a Sandbox tester account on a device (the owner makes it in App Store Connect).
- Android: add the owner's Google account as a licence tester in Play Console. Purchases from a closed-test build are free test purchases.
- Products must exist in both consoles (#189): App Store non-consumable `app.versesandvinyl.pro`, Play one-time product `pro`. Play shows products only to a build uploaded to a test track with the same package name, so the V&V Preview app (`app.versesandvinyl.preview`) cannot buy on Android. Test Android purchases on the `main` app ("Verses & Vinyl") from the closed test track.
- On the web export (e2e) the module is not there: a `pro.web.ts` port returns a fake store that the e2e tests drive.

## Native change

Adding `expo-iap` changes the fingerprint: after merge, `main` and `preview` builds (`.github/dev-process.md`). iOS needs the In-App Purchase capability on both App IDs; EAS adds it from the plugin, but check the first build with `eas build:view`.

## Sources

- expo-iap docs, unified APIs and `useIAP`: https://hyochan.github.io/expo-iap/api/methods/unified-apis, https://hyochan.github.io/expo-iap/api/use-iap
- expo-iap 6.7.4 package (read on 2026-12-18): `package.json` (`expo ^58.1.0`), `build/purchase-flow-confirmers.js` (`confirmOnDeviceIOS`), `plugin/build/withIAP.js` (`iapkitApiKey` only when set).
