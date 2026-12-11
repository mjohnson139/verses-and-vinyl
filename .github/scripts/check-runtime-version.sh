#!/usr/bin/env bash
# Fails if an update for <variant> could not reach the latest build of that
# app variant. Run from app/ with EXPO_TOKEN set, before `npm run update:<variant>`.
#
# The `fingerprint` runtime version hashes the native side and the app config
# (app/app.config.ts), so a native change, a new package or an edited
# package.json script gives a new runtime version. An update carrying it
# reaches no installed app until a new build of that variant exists.
#
# "The latest build" is the newest finished build of the variant's app id,
# from either source:
# - a cloud build of the variant's profile (it has `runtime.version`);
# - a build made on the owner's Mac and sent with `eas upload` (it has no
#   profile and no `runtime.version`, but its `fingerprint.hash` is the
#   runtime version; checked on uploaded builds 94463a99 and 5b265344).
# A build of another profile (production) never counts.
set -euo pipefail

variant="${1:?usage: check-runtime-version.sh <main|preview>}"
# The platforms to check, separated by spaces. The workflow sets "ios" for now
# (owner, 2026-12-10: Android is not tested). Unset checks both.
platforms="${CHECK_PLATFORMS:-ios android}"
failed=0

config=$(APP_VARIANT="$variant" npx expo config --type public --json)

for platform in $platforms; do
  case "$platform" in
    ios) app_id=$(jq -r '.ios.bundleIdentifier // empty' <<<"$config") ;;
    android) app_id=$(jq -r '.android.package // empty' <<<"$config") ;;
    *)
      echo "::error title=Unknown platform::CHECK_PLATFORMS has '$platform'. Use ios, android or both."
      exit 1
      ;;
  esac
  here=$(APP_VARIANT="$variant" npx expo-updates runtimeversion:resolve --platform "$platform" | tail -n 1 | jq -r '.runtimeVersion')
  latest=$(eas build:list --platform "$platform" --status finished --limit 30 --json --non-interactive \
    | jq -c --arg id "$app_id" --arg profile "$variant" \
      '[.[] | select(.appIdentifier == $id and (.buildProfile == $profile or .buildProfile == null))]
       | sort_by(.createdAt) | last // empty
       | {id, source: (if .buildProfile then "cloud build" else "uploaded build" end), runtime: (.runtime.version // .fingerprint.hash // "")}')
  built=$(jq -r '.runtime // empty' <<<"${latest:-null}")
  if [[ -z "$latest" || -z "$built" ]]; then
    echo "::error title=No $variant build for $platform::There is no finished $variant build ($app_id) for $platform with a runtime version, so no app would get this update. Make one: eas build --profile $variant --platform $platform, or a local build sent with eas upload."
    failed=1
  elif [[ "$here" != "$built" ]]; then
    echo "::error title=Native change: build $variant for $platform first::This commit's runtime version for $platform is $here, but the latest $variant build ($(jq -r '"\(.source) \(.id)"' <<<"$latest")) has $built, so the update would reach no app. Something native changed (a package, app.json or app.config.ts, a package.json script). Make a new $variant build for $platform."
    failed=1
  else
    echo "$platform: runtime version $here matches the latest $variant build ($(jq -r '"\(.source) \(.id)"' <<<"$latest"))."
  fi
done

exit "$failed"
