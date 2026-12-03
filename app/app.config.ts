import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the app's config; this picks the app variant from
 * APP_VARIANT (owner decisions, 2026-12-01 and 2026-12-02, docs/decisions.md).
 *
 * Two internal test apps sit side by side on the owner's devices, each with
 * its own update channel:
 * - `main`: "Verses & Vinyl", the base bundle id (`app.versesandvinyl`), the
 *   `main` channel. Every merge to main reaches it. Same id as the store app,
 *   so it installs over earlier test builds with the songs kept.
 * - `preview`: "V&V Preview", `app.versesandvinyl.preview`, an orange icon,
 *   the `preview` channel. Every push to an open PR reaches it.
 *
 * Fails closed: anything else (production, development, a local release
 * build, a new profile) is the base app with no update URL and updates off,
 * so the app songwriters install never contacts Expo's update service.
 *
 * Updates must be published with the same APP_VARIANT as the build they
 * target (`npm run update:main` / `update:preview` do): the `fingerprint`
 * runtime version hashes this config, so each variant has its own.
 */
export type AppVariant = 'main' | 'preview' | 'production';

export function appVariant(raw: string | undefined): AppVariant {
  return raw === 'main' || raw === 'preview' ? raw : 'production';
}

export const PREVIEW_ID = 'app.versesandvinyl.preview';

/**
 * iOS shows the share extension only for zips and JSON files (a backup, or
 * song files), not for every photo or link.
 */
export const SHARE_ACTIVATION_RULE =
  'SUBQUERY(extensionItems, $item, SUBQUERY($item.attachments, $a, ' +
  'ANY $a.registeredTypeIdentifiers UTI-CONFORMS-TO "public.zip-archive" OR ' +
  'ANY $a.registeredTypeIdentifiers UTI-CONFORMS-TO "public.json").@count >= 1).@count >= 1';

/** What a share from Files, Mail or Drive can hand the app on Android. */
export const SHARE_MIME_TYPES = ['application/zip', 'application/x-zip-compressed', 'application/json'];

/**
 * "Send to" Verses & Vinyl (expo-sharing's share extension on iOS, a share
 * intent on Android), so a backup or a song file can come back in from
 * another app. Each app variant has its own extension and App Group, since
 * the two test apps sit side by side.
 */
export function sharingPlugin(bundleId: string): [string, Record<string, unknown>] {
  return [
    'expo-sharing',
    {
      ios: {
        enabled: true,
        extensionBundleIdentifier: `${bundleId}.ShareExtension`,
        appGroupId: `group.${bundleId}`,
        activationRule: SHARE_ACTIVATION_RULE,
      },
      android: { enabled: true, singleShareMimeTypes: SHARE_MIME_TYPES, multipleShareMimeTypes: SHARE_MIME_TYPES },
    },
  ];
}

export function withVariant(config: ExpoConfig, raw: string | undefined): ExpoConfig {
  const variant = appVariant(raw);
  const projectId = (config.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const updatesOn = variant !== 'production' && !!projectId;
  const bundleId = variant === 'preview' ? PREVIEW_ID : config.ios?.bundleIdentifier;
  if (!bundleId) throw new Error('app.json needs ios.bundleIdentifier (the share extension is named after it)');
  const out: ExpoConfig = {
    ...config,
    plugins: [...(config.plugins ?? []), sharingPlugin(bundleId)],
    runtimeVersion: { policy: 'fingerprint' },
    updates: updatesOn ? { url: `https://u.expo.dev/${projectId}`, enabled: true } : { enabled: false },
  };
  if (variant !== 'preview') return out;
  return {
    ...out,
    name: 'V&V Preview',
    scheme: 'versesandvinyl-preview',
    icon: './assets/icon-preview.png',
    ios: { ...config.ios, bundleIdentifier: PREVIEW_ID },
    android: {
      ...config.android,
      package: PREVIEW_ID,
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        backgroundColor: '#FEEEE6',
        foregroundImage: './assets/android-icon-foreground-preview.png',
        backgroundImage: './assets/android-icon-background-preview.png',
      },
    },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => withVariant(config as ExpoConfig, process.env.APP_VARIANT);
