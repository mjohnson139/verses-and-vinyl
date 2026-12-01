import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the app's config; this adds over-the-air updates for test
 * builds only (owner decision, 2026-12-01, docs/decisions.md).
 *
 * Fails closed: updates are on, with an update URL, only when
 * APP_VARIANT=preview. The preview build profile sets it (eas.json), and so
 * does `npm run update:preview`, which must: the `fingerprint` runtime
 * version hashes this config, so an update published without it would carry
 * a different runtime version and never reach a preview build. Every other
 * build (production, a local release build, a new profile) has no update URL
 * and updates off, so the app songwriters install never contacts Expo's
 * update service.
 */
export function withUpdates(config: ExpoConfig, variant: string | undefined): ExpoConfig {
  const projectId = (config.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const preview = variant === 'preview' && !!projectId;
  return {
    ...config,
    runtimeVersion: { policy: 'fingerprint' },
    updates: preview ? { url: `https://u.expo.dev/${projectId}`, enabled: true } : { enabled: false },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => withUpdates(config as ExpoConfig, process.env.APP_VARIANT);
