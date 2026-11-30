---
title: npx expo install fails behind the agent proxy; use EXPO_OFFLINE=1
module: app
date: 2026-11-30
problem_type: build_error
component: tooling
severity: medium
tags: [expo, expo-install, cloud-session, proxy, network]
symptoms:
  - "npx expo install <pkg> prints: HTTP Proxy Network Error: Forbidden (agent proxy: no rule or network setting allows this host)"
  - "Unable to fetch compatibility data from React Native Directory. Skipping check."
root_cause: expo install asks the Expo API for SDK-compatible versions, and the cloud session's network policy does not allow that host
resolution_type: workaround
---

# `npx expo install` fails behind the agent proxy; use `EXPO_OFFLINE=1`

## Symptom

In a Claude Code cloud session, `npx expo install react-dom react-native-web @expo/metro-runtime` (from `app/`) fails with `HTTP Proxy Network Error: Forbidden (agent proxy: no rule or network setting allows this host)`. Plain `npm install` works, because the npm registry is allowed.

## Cause

`expo install` looks up SDK-compatible versions from the Expo API before it calls npm. The session's network policy allows package registries but not the Expo API host.

## Fix

```bash
cd app
EXPO_OFFLINE=1 npx expo install <pkg>
EXPO_OFFLINE=1 npx expo install <pkg> -- -D   # dev dependency
```

Offline mode resolves versions from the `bundledNativeModules.json` that ships inside the installed `expo` package, which is the same table the API serves for that SDK. It still installs from the npm registry. Verified while scaffolding: it pinned `react-dom 19.3.0`, `react-native-web ~0.21.4` and `@expo/metro-runtime ~58.0.17` for SDK 58, matching words-and-waffles on the same SDK.

## Watch for

- `expo install` puts packages under `dependencies` unless you pass `-- -D`. Linters such as `eslint-config-expo` belong in `devDependencies`; move them if they land in the wrong place.
- `expo` must already be installed (`npm install` at the root first), or offline mode can't read the bundled table and fails with "Cannot determine the project's Expo SDK version".
- Offline mode skips the React Native Directory check. That check only warns about new-architecture support; run `npx expo-doctor` on a machine with full network before a release.
