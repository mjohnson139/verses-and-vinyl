import { describe, expect, it } from 'vitest';
import { buildLabel, type BuildInfo } from '../buildLabel';

const base: BuildInfo = {
  platform: 'ios',
  version: '0.1.0',
  build: '12',
  channel: 'preview',
  updatesEnabled: true,
  embedded: true,
  updateId: null,
  updateCreatedAt: null,
};
const uuid = '01a22f36-3bf4-767f-aab1-bbc10b484f71'; // a real EAS (UUIDv7) id
const downloaded = { ...base, embedded: false, updateId: uuid, updateCreatedAt: new Date(2026, 11, 1, 12) };

describe('buildLabel', () => {
  it('shows web only', () => {
    expect(buildLabel({ ...downloaded, platform: 'web' })).toBe('web');
  });
  it('shows a built-in preview build', () => {
    expect(buildLabel(base)).toBe('v0.1.0 (12) · preview · built-in');
  });
  it('shows a downloaded update with id and date', () => {
    expect(buildLabel(downloaded)).toBe('v0.1.0 (12) · preview · update b484f71 · Dec 1');
  });
  it('takes the last 7 characters, dashes removed: the start of a UUIDv7 is a shared timestamp', () => {
    expect(buildLabel({ ...downloaded, updateId: 'ab-cd-ef12-3456' })).toContain('update f123456');
    expect(buildLabel({ ...downloaded, updateId: '01a22f36-3bf4-79d4-85f3-34f9c46147d2' })).toContain('update 46147d2');
  });
  it('shows a downloaded update with no date', () => {
    expect(buildLabel({ ...downloaded, updateCreatedAt: null })).toBe('v0.1.0 (12) · preview · update b484f71');
  });
  it('says built-in when updates are on but there is no update id', () => {
    expect(buildLabel({ ...base, embedded: false })).toBe('v0.1.0 (12) · preview · built-in');
  });
  it('shows only the version when updates are off', () => {
    expect(buildLabel({ ...base, channel: null, updatesEnabled: false, build: '5', version: '1.0.0' })).toBe('v1.0.0 (5)');
  });
  it('keeps the channel when updates are off', () => {
    expect(buildLabel({ ...base, updatesEnabled: false })).toBe('v0.1.0 (12) · preview');
  });
  it('omits a null build', () => {
    expect(buildLabel({ ...base, build: null })).toBe('v0.1.0 · preview · built-in');
  });
  it('uses v? for a null version', () => {
    expect(buildLabel({ ...base, version: null })).toBe('v? (12) · preview · built-in');
  });
  it('omits an empty channel', () => {
    expect(buildLabel({ ...base, channel: '' })).toBe('v0.1.0 (12) · built-in');
  });
  it('uses fixed English month names', () => {
    expect(buildLabel({ ...downloaded, updateCreatedAt: new Date(2026, 0, 31, 12) })).toContain('Jan 31');
  });
});
