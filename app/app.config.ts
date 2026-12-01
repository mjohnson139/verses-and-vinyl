import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the app's config; this adds over-the-air updates.
 *
 * Owner decision, 2026-12-01 (docs/decisions.md): only test builds take
 * updates. Preview builds check the `preview` channel (eas.json); the
 * production build sets APP_VARIANT=production and has updates off, so the
 * app songwriters install never contacts Expo's update service.
 *
 * Updates are on unless the build says production, not the other way round:
 * `eas update` reads this config without a build profile's env, and the
 * `fingerprint` runtime version hashes it, so a preview build and an update
 * for it must resolve to the same config.
 */
const PROJECT_ID = 'b071e15b-b00f-44de-a810-8f8d81b0f42a';

export default ({ config }: ConfigContext): ExpoConfig => {
  const production = process.env.APP_VARIANT === 'production';
  return {
    ...(config as ExpoConfig),
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      url: `https://u.expo.dev/${PROJECT_ID}`,
      enabled: !production,
    },
  };
};
