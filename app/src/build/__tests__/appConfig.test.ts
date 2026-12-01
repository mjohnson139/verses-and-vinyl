import type { ExpoConfig } from 'expo/config';
import { withUpdates } from '../../../app.config';
import appJson from '../../../app.json';
import easJson from '../../../eas.json';
import pkg from '../../../package.json';

const base = appJson.expo as unknown as ExpoConfig;
const URL = 'https://u.expo.dev/b071e15b-b00f-44de-a810-8f8d81b0f42a';

describe('app config: over-the-air updates only in preview builds', () => {
  it('preview builds take updates from the project URL', () => {
    const c = withUpdates(base, 'preview');
    expect(c.updates).toEqual({ url: URL, enabled: true });
    expect(c.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  it.each([undefined, '', 'production', 'development', 'Preview'])('any other variant (%s) has updates off and no URL', (variant) => {
    const c = withUpdates(base, variant);
    expect(c.updates).toEqual({ enabled: false });
  });

  it('keeps everything from app.json', () => {
    const c = withUpdates(base, 'preview');
    expect(c.extra).toEqual(base.extra);
    expect(c.owner).toBe(base.owner);
    expect(c.ios?.bundleIdentifier).toBe(base.ios?.bundleIdentifier);
  });

  it('eas.json: the preview profile sets APP_VARIANT=preview on the preview channel; production sets nothing', () => {
    expect(easJson.build.preview.env.APP_VARIANT).toBe('preview');
    expect(easJson.build.preview.channel).toBe('preview');
    expect(JSON.stringify(easJson.build.production)).not.toContain('APP_VARIANT');
    expect(JSON.stringify(easJson.build.development)).not.toContain('APP_VARIANT');
  });

  it('the update script publishes with the same variant the preview build has', () => {
    expect(pkg.scripts['update:preview']).toMatch(/^APP_VARIANT=preview eas update --channel preview\b/);
  });
});
