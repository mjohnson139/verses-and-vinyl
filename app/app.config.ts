import fs from 'node:fs';
import path from 'node:path';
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

/** The helper's key lives in the keychain / Keystore. No Face ID use, so no Face ID text; Android backup rules keep the key out of backups. */
export function secureStorePlugin(): [string, Record<string, unknown>] {
  return ['expo-secure-store', { faceIDPermission: false, configureAndroidBackup: true }];
}

/**
 * Demo playback (#176): play only, in the app. No microphone permission on either platform and no background
 * playback (no foreground service on Android, no `audio` background mode on iOS).
 */
export function audioPlugin(): [string, Record<string, unknown>] {
  return ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false, enableBackgroundRecording: false }];
}

export function withVariant(config: ExpoConfig, raw: string | undefined): ExpoConfig {
  const variant = appVariant(raw);
  const projectId = (config.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const updatesOn = variant !== 'production' && !!projectId;
  const bundleId = variant === 'preview' ? PREVIEW_ID : config.ios?.bundleIdentifier;
  if (!bundleId) throw new Error('app.json needs ios.bundleIdentifier (the share extension is named after it)');
  const out: ExpoConfig = {
    ...config,
    plugins: [...(config.plugins ?? []), sharingPlugin(bundleId), secureStorePlugin(), audioPlugin()],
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
        backgroundColor: '#FFE6D2',
        foregroundImage: './assets/android-icon-foreground-preview.png',
        backgroundImage: './assets/android-icon-background-preview.png',
      },
    },
  };
}

/** The app's own bundle ids in a generated Xcode project (share extensions left out). */
export function xcodeBundleIds(pbxproj: string): string[] {
  const ids = [...pbxproj.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = "?([^";\s]+)"?;/g)].map((m) => m[1]!);
  return [...new Set(ids)].filter((id) => !id.endsWith('.ShareExtension'));
}

/** The applicationId in a generated android/app/build.gradle, or null. */
export function gradleApplicationId(gradle: string): string | null {
  return /applicationId\s+['"]([^'"]+)['"]/.exec(gradle)?.[1] ?? null;
}

/**
 * Stops when a generated app/ios or app/android folder belongs to another app
 * variant. EAS reads the bundle id from a native folder when one exists, not
 * from this config, so a folder left by `APP_VARIANT=preview expo prebuild`
 * turned a `main` build into a "Verses & Vinyl" that installed over V&V
 * Preview (2026-12-03). Native folders are generated and never committed:
 * deleting them is always safe.
 */
export function checkNativeFolders(config: ExpoConfig, appDir: string): void {
  const wantIos = config.ios?.bundleIdentifier;
  const iosDir = path.join(appDir, 'ios');
  if (wantIos && fs.existsSync(iosDir)) {
    for (const entry of fs.readdirSync(iosDir)) {
      const pbx = path.join(iosDir, entry, 'project.pbxproj');
      if (!entry.endsWith('.xcodeproj') || !fs.existsSync(pbx)) continue;
      const ids = xcodeBundleIds(fs.readFileSync(pbx, 'utf8'));
      if (ids.length && !ids.includes(wantIos)) {
        throw new Error(`app/ios is for ${ids.join(', ')}, but this build is ${wantIos}. Delete app/ios (it is generated) and run the command again.`);
      }
    }
  }
  const wantAndroid = config.android?.package;
  const gradle = path.join(appDir, 'android', 'app', 'build.gradle');
  if (wantAndroid && fs.existsSync(gradle)) {
    const id = gradleApplicationId(fs.readFileSync(gradle, 'utf8'));
    if (id && id !== wantAndroid) {
      throw new Error(`app/android is for ${id}, but this build is ${wantAndroid}. Delete app/android (it is generated) and run the command again.`);
    }
  }
}

/**
 * Whether to look at native folders now: not on EAS's build servers (they
 * start from a clean checkout) and not inside `expo prebuild` or `expo run`,
 * which write the folders themselves and read this config again half-way,
 * while app/ios still holds the template's placeholder id.
 */
export function shouldCheckNativeFolders(env: Record<string, string | undefined>, argv: string[]): boolean {
  if (env.EAS_BUILD) return false;
  return !argv.some((a) => a === 'prebuild' || a.startsWith('run:'));
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const out = withVariant(config as ExpoConfig, process.env.APP_VARIANT);
  if (shouldCheckNativeFolders(process.env, process.argv)) checkNativeFolders(out, __dirname);
  return out;
};
