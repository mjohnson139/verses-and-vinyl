#!/usr/bin/env bash
# Fails if an update for <variant> could not reach the latest build of that
# profile. Run from app/ with EXPO_TOKEN set, before `npm run update:<variant>`.
#
# The `fingerprint` runtime version hashes the native side and the app config
# (app/app.config.ts), so a native change, a new package or an edited
# package.json script gives a new runtime version. An update carrying it
# reaches no installed app until a new build of that profile exists.
set -euo pipefail

variant="${1:?usage: check-runtime-version.sh <main|preview>}"
# The platforms to check, separated by spaces. The workflow sets "ios" for now
# (owner, 2026-12-10: Android is not tested). Unset checks both.
platforms="${CHECK_PLATFORMS:-ios android}"
failed=0

for platform in $platforms; do
  if [[ "$platform" != ios && "$platform" != android ]]; then
    echo "::error title=Unknown platform::CHECK_PLATFORMS has '$platform'. Use ios, android or both."
    exit 1
  fi
  here=$(APP_VARIANT="$variant" npx expo-updates runtimeversion:resolve --platform "$platform" | tail -n 1 | jq -r '.runtimeVersion')
  built=$(eas build:list --build-profile "$variant" --platform "$platform" --status finished --limit 1 --json --non-interactive \
    | jq -r '.[0].runtime.version // empty')
  if [[ -z "$built" ]]; then
    echo "::error title=No $variant build for $platform::There is no finished '$variant' build for $platform, so no app would get this update. Start one: eas build --profile $variant --platform $platform"
    failed=1
  elif [[ "$here" != "$built" ]]; then
    echo "::error title=Native change: build $variant for $platform first::This commit's runtime version for $platform is $here, but the latest '$variant' build has $built, so the update would reach no app. Something native changed (a package, app.json or app.config.ts, a package.json script). Start a build: eas build --profile $variant --platform $platform"
    failed=1
  else
    echo "$platform: runtime version $here matches the latest '$variant' build."
  fi
done

exit "$failed"
