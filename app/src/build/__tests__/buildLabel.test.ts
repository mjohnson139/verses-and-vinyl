import { describe, expect, it } from 'vitest';
import { buildLabel, type BuildInfo } from '../buildLabel';

const base: BuildInfo = {
  platform: 'ios',
  version: '0.1.0',
  build: '12',
  commit: '47dfe35',
  channel: 'preview',
  updatesEnabled: true,
  embedded: true,
  updateCreatedAt: null,
};
const downloaded: BuildInfo = { ...base, commit: 'a1b2c3d', embedded: false, updateCreatedAt: new Date(2026, 11, 1, 12) };

describe('buildLabel', () => {
  it('shows web and the commit on the web build', () => {
    expect(buildLabel({ ...base, platform: 'web' })).toBe('web · 47dfe35');
    expect(buildLabel({ ...base, platform: 'web', commit: null })).toBe('web');
  });
  it('shows a built-in preview build with its commit', () => {
    expect(buildLabel(base)).toBe('v0.1.0 (12) · 47dfe35 · preview · built-in');
  });
  it('shows a downloaded update with its own commit and date', () => {
    expect(buildLabel(downloaded)).toBe('v0.1.0 (12) · a1b2c3d · preview · update Dec 1');
  });
  it('shows a downloaded update with no date', () => {
    expect(buildLabel({ ...downloaded, updateCreatedAt: null })).toBe('v0.1.0 (12) · a1b2c3d · preview · update');
  });
  it('leaves out a missing commit (a bundle made before commits were inlined)', () => {
    expect(buildLabel({ ...base, commit: null })).toBe('v0.1.0 (12) · preview · built-in');
  });
  it('shows only the version and commit when updates are off', () => {
    expect(buildLabel({ ...base, channel: null, updatesEnabled: false, build: '5', version: '1.0.0' })).toBe('v1.0.0 (5) · 47dfe35');
  });
  it('keeps the channel when updates are off', () => {
    expect(buildLabel({ ...base, updatesEnabled: false })).toBe('v0.1.0 (12) · 47dfe35 · preview');
  });
  it('omits a null build', () => {
    expect(buildLabel({ ...base, build: null })).toBe('v0.1.0 · 47dfe35 · preview · built-in');
  });
  it('uses v? for a null version', () => {
    expect(buildLabel({ ...base, version: null })).toBe('v? (12) · 47dfe35 · preview · built-in');
  });
  it('omits an empty channel', () => {
    expect(buildLabel({ ...base, channel: '' })).toBe('v0.1.0 (12) · 47dfe35 · built-in');
  });
  it('uses fixed English month names', () => {
    expect(buildLabel({ ...downloaded, updateCreatedAt: new Date(2026, 0, 31, 12) })).toContain('update Jan 31');
  });
});
