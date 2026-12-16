/// <reference types="node" />
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ExpoConfig } from 'expo/config';
import { PREVIEW_ID, checkNativeFolders, gradleApplicationId, shouldCheckNativeFolders, withVariant, xcodeBundleIds } from '../../../app.config';
import appJson from '../../../app.json';
import easJson from '../../../eas.json';
import pkg from '../../../package.json';

const base = appJson.expo as unknown as ExpoConfig;
const URL = 'https://u.expo.dev/b071e15b-b00f-44de-a810-8f8d81b0f42a';
const appDir = path.resolve(__dirname, '../../..');

describe('app config: main variant', () => {
  const c = withVariant(base, 'main');

  it('takes updates from the project URL with the fingerprint runtime version', () => {
    expect(c.updates).toEqual({ url: URL, enabled: true });
    expect(c.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it('is the base app', () => {
    expect(c.name).toBe('Verses & Vinyl');
    expect(c.ios?.bundleIdentifier).toBe('app.versesandvinyl');
    expect(c.android?.package).toBe('app.versesandvinyl');
    expect(c.scheme).toBe(base.scheme);
    expect(c.icon).toBe(base.icon);
  });
});

describe('app config: preview variant', () => {
  const c = withVariant(base, 'preview');

  it('takes updates from the same project URL', () => {
    expect(c.updates).toEqual({ url: URL, enabled: true });
    expect(c.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it('is a separate app named V&V Preview', () => {
    expect(PREVIEW_ID).toBe('app.versesandvinyl.preview');
    expect(c.name).toBe('V&V Preview');
    expect(c.ios?.bundleIdentifier).toBe('app.versesandvinyl.preview');
    expect(c.android?.package).toBe('app.versesandvinyl.preview');
    expect(c.scheme).toBe('versesandvinyl-preview');
  });

  it('uses the orange icons and keeps the monochrome image', () => {
    expect(c.icon).toBe('./assets/icon-preview.png');
    expect(c.android?.adaptiveIcon).toMatchObject({
      foregroundImage: './assets/android-icon-foreground-preview.png',
      backgroundImage: './assets/android-icon-background-preview.png',
      monochromeImage: base.android?.adaptiveIcon?.monochromeImage,
    });
  });

  it('keeps the other ios and android settings from app.json', () => {
    expect(c.ios?.supportsTablet).toBe(base.ios?.supportsTablet);
    expect(c.android?.predictiveBackGestureEnabled).toBe(base.android?.predictiveBackGestureEnabled);
  });

  it('names image files that exist, and the icon differs from the original', () => {
    const paths = [c.icon, c.android?.adaptiveIcon?.foregroundImage, c.android?.adaptiveIcon?.backgroundImage] as string[];
    for (const p of paths) expect(fs.existsSync(path.join(appDir, p))).toBe(true);
    const original = fs.readFileSync(path.join(appDir, 'assets/icon.png'));
    const preview = fs.readFileSync(path.join(appDir, 'assets/icon-preview.png'));
    expect(preview.equals(original)).toBe(false);
  });
});

describe('app config: every other variant fails closed', () => {
  it.each([undefined, '', 'production', 'development', 'Preview', 'MAIN', 'main '])('%j has updates off, no URL, and the base app', (variant) => {
    const c = withVariant(base, variant);
    expect(c.updates).toEqual({ enabled: false });
    expect(c.name).toBe(base.name);
    expect(c.ios?.bundleIdentifier).toBe(base.ios?.bundleIdentifier);
    expect(c.android?.package).toBe(base.android?.package);
    expect(c.icon).toBe(base.icon);
  });

  it.each(['main', 'preview'])('%s has updates off when app.json has no projectId', (variant) => {
    const noProject = { ...base, extra: {} } as ExpoConfig;
    expect(withVariant(noProject, variant).updates).toEqual({ enabled: false });
  });

  it.each([undefined, 'main', 'preview'])('keeps extra and owner from app.json (%s)', (variant) => {
    const c = withVariant(base, variant);
    expect(c.extra).toEqual(base.extra);
    expect(c.owner).toBe(base.owner);
  });
});

describe('eas.json and npm scripts agree on the variants', () => {
  it.each(['main', 'preview'] as const)('the %s profile, channel and update script line up', (v) => {
    const profile = easJson.build[v];
    expect(profile.env.APP_VARIANT).toBe(v);
    expect(profile.channel).toBe(v);
    expect(profile.distribution).toBe('internal');
    expect(profile.environment).toBe('preview');
    const script = pkg.scripts[`update:${v}` as 'update:main' | 'update:preview'];
    expect(script).toMatch(new RegExp(`^APP_VARIANT=${v} eas update --channel ${v} --environment preview\\b`));
    expect(script).toContain('--non-interactive');
  });

  it('production and development builds set neither a variant nor a channel', () => {
    for (const p of [easJson.build.production, easJson.build.development]) {
      expect(JSON.stringify(p)).not.toContain('APP_VARIANT');
      expect(JSON.stringify(p)).not.toContain('channel');
    }
  });
});

describe('app config: receiving shares', () => {
  const sharing = (c: ExpoConfig) => {
    const entry = c.plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-sharing') as [string, Record<string, Record<string, unknown>>] | undefined;
    expect(entry).toBeDefined();
    return entry![1];
  };

  it.each([
    ['main', 'app.versesandvinyl'],
    ['preview', 'app.versesandvinyl.preview'],
    [undefined, 'app.versesandvinyl'],
  ])('%s has its own share extension and App Group', (variant, id) => {
    const { ios, android } = sharing(withVariant(base, variant));
    expect(ios).toMatchObject({ enabled: true, extensionBundleIdentifier: `${id}.ShareExtension`, appGroupId: `group.${id}` });
    expect(android).toMatchObject({ enabled: true });
  });

  it('takes zips and JSON files only', () => {
    const { ios, android } = sharing(withVariant(base, 'preview'));
    expect(ios!.activationRule).toContain('public.zip-archive');
    expect(ios!.activationRule).toContain('public.json');
    expect(android!.singleShareMimeTypes).toEqual(['application/zip', 'application/x-zip-compressed', 'application/json']);
    expect(android!.multipleShareMimeTypes).toEqual(android!.singleShareMimeTypes);
  });

  it('keeps plugins from app.json and adds sharing once', () => {
    const withOther = { ...base, plugins: ['expo-foo'] } as ExpoConfig;
    const c = withVariant(withOther, 'main');
    expect(c.plugins?.[0]).toBe('expo-foo');
    expect(c.plugins?.filter((p) => Array.isArray(p) && p[0] === 'expo-sharing')).toHaveLength(1);
  });
});

describe('app config: demo playback (#176)', () => {
  it.each(['main', 'preview', undefined])('%s plays audio with no microphone and no background playback', (variant) => {
    const c = withVariant(base, variant);
    const entries = c.plugins?.filter((p) => (Array.isArray(p) ? p[0] : p) === 'expo-audio') ?? [];
    expect(entries).toHaveLength(1);
    expect((entries[0] as [string, Record<string, unknown>])[1]).toEqual({
      microphonePermission: false,
      recordAudioAndroid: false,
      enableBackgroundPlayback: false,
      enableBackgroundRecording: false,
    });
  });
});

describe('app config: a native folder from another variant stops the build', () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vv-native-'));
  const pbx = (ids: string[]) => ids.map((id) => `\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = ${id};\n`).join('');
  const withIos = (ids: string[]) => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'ios', 'VVPreview.xcodeproj'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'ios', 'VVPreview.xcodeproj', 'project.pbxproj'), pbx(ids));
    return dir;
  };
  const withAndroid = (id: string) => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'android', 'app'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'android', 'app', 'build.gradle'), `android {\n    defaultConfig {\n        applicationId '${id}'\n    }\n}\n`);
    return dir;
  };

  it('reads the app ids, leaving the share extension out', () => {
    expect(xcodeBundleIds(pbx(['app.versesandvinyl.preview', '"app.versesandvinyl.preview.ShareExtension"', 'app.versesandvinyl.preview']))).toEqual(['app.versesandvinyl.preview']);
    expect(gradleApplicationId(`applicationId "app.versesandvinyl"`)).toBe('app.versesandvinyl');
    expect(gradleApplicationId('nothing here')).toBeNull();
  });

  it('passes with no native folders', () => {
    expect(() => checkNativeFolders(withVariant(base, 'main'), tmp())).not.toThrow();
  });

  it('passes when the folders match the variant', () => {
    expect(() => checkNativeFolders(withVariant(base, 'preview'), withIos([PREVIEW_ID, `${PREVIEW_ID}.ShareExtension`]))).not.toThrow();
    expect(() => checkNativeFolders(withVariant(base, 'main'), withAndroid('app.versesandvinyl'))).not.toThrow();
  });

  it('stops a main build over a preview ios folder, and says what to delete', () => {
    expect(() => checkNativeFolders(withVariant(base, 'main'), withIos([PREVIEW_ID]))).toThrow(/app\/ios is for app\.versesandvinyl\.preview, but this build is app\.versesandvinyl\. Delete app\/ios/);
  });

  it('stops a preview build over a main android folder', () => {
    expect(() => checkNativeFolders(withVariant(base, 'preview'), withAndroid('app.versesandvinyl'))).toThrow(/Delete app\/android/);
  });
});

describe('app config: when native folders are checked', () => {
  const node = ['/usr/bin/node', '/app/node_modules/.bin/expo'];
  it('checks when eas build reads the config on a computer (expo config)', () => {
    expect(shouldCheckNativeFolders({}, [...node, 'config', '--json'])).toBe(true);
  });
  it('skips on EAS build servers, which start clean', () => {
    expect(shouldCheckNativeFolders({ EAS_BUILD: 'true' }, [...node, 'config', '--json'])).toBe(false);
  });
  it('skips inside expo prebuild and expo run, which write the folders and see the template id half-way', () => {
    expect(shouldCheckNativeFolders({}, [...node, 'prebuild', '--no-install', '--platform', 'ios'])).toBe(false);
    expect(shouldCheckNativeFolders({}, [...node, 'run:ios'])).toBe(false);
  });
});
