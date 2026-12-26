import { createSong } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { createStore } from '../../store/core';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { defaultSettings, parseSettings, readSettings, SETTINGS_FILE, writeSettings } from '../settings';

const ROOT = '/data';

describe('settings', () => {
  it('has the helper off by default', () => {
    expect(defaultSettings()).toEqual({
      version: 1,
      helper: { enabled: false, provider: 'anthropic', model: null },
      music: { enabled: false, model: 'google/lyria-3-pro-preview' },
      keySound: true,
    });
    expect(readSettings(createFakeFs().fs, ROOT)).toEqual(defaultSettings());
  });

  it('falls back to the defaults for damaged or unknown files, and never throws', () => {
    for (const text of ['', '{', 'null', '[]', '"on"', '{"version":2,"helper":{"enabled":true}}', '{"helper":{"enabled":true}}']) {
      expect(parseSettings(text)).toEqual(defaultSettings());
    }
  });

  it('turns the helper on only for a real true', () => {
    expect(parseSettings('{"version":1,"helper":{"enabled":"yes"}}').helper.enabled).toBe(false);
    expect(parseSettings('{"version":1}').helper.enabled).toBe(false);
    expect(parseSettings('{"version":1,"helper":{"enabled":true}}').helper.enabled).toBe(true);
  });

  it('keeps the key sound on unless it was turned off (#256)', () => {
    expect(parseSettings('{"version":1}').keySound).toBe(true);
    expect(parseSettings('{"version":1,"keySound":"no"}').keySound).toBe(true);
    expect(parseSettings('{"version":1,"keySound":false}').keySound).toBe(false);
  });

  it('round-trips through the Fs and leaves no temp file', () => {
    const { fs, files } = createFakeFs();
    const on = { ...defaultSettings(), helper: { enabled: true, provider: 'anthropic' as const, model: null } };
    writeSettings(fs, ROOT, on);
    expect(readSettings(fs, ROOT)).toEqual(on);
    expect([...files.keys()]).toEqual([`${ROOT}/${SETTINGS_FILE}`]);
  });

  it('keeps the provider and a well-formed OpenRouter model, and drops anything else (epic #162)', () => {
    const or = parseSettings(JSON.stringify({ version: 1, helper: { enabled: true, provider: 'openrouter', model: 'openai/gpt-5.6-terra' } }));
    expect(or.helper).toEqual({ enabled: true, provider: 'openrouter', model: 'openai/gpt-5.6-terra' });
    expect(parseSettings(JSON.stringify({ version: 1, helper: { enabled: true, provider: 'evil', model: 'x' } })).helper).toEqual({ enabled: true, provider: 'anthropic', model: null });
    expect(parseSettings(JSON.stringify({ version: 1, helper: { provider: 'openrouter', model: 'https://evil.example/x' } })).helper.model).toBeNull();
    expect(parseSettings(JSON.stringify({ version: 1, helper: { provider: 'openrouter', model: 42 } })).helper.model).toBeNull();
  });

  it('reads a damaged file as the defaults', () => {
    const { fs } = createFakeFs();
    fs.mkdirp(ROOT);
    fs.writeText(`${ROOT}/${SETTINGS_FILE}`, '{"version":1,"helper":{"enab');
    expect(readSettings(fs, ROOT)).toEqual(defaultSettings());
  });

  it('is not a song: not listed, not exported, not rebuilt into the index', async () => {
    const { fs } = createFakeFs();
    const store = createStore(fs, ROOT, { now: () => 1 });
    const song = { ...createSong(100, () => 's1'), id: 's1', title: 'Only song' };
    await store.saveSong(song);
    writeSettings(fs, ROOT, { ...defaultSettings(), helper: { enabled: true, provider: 'anthropic', model: null } });

    expect((await store.listSongs()).map((e) => e.id)).toEqual(['s1']);
    expect((await store.rescan()).map((e) => e.id)).toEqual(['s1']);
    const exported = await store.exportSongs();
    expect(exported.map((e) => e.id)).toEqual(['s1']);
    expect(exported.some((e) => e.text.includes('"helper"'))).toBe(false);
    // A launch recovery pass keeps the settings file as it was.
    const reopened = createStore(fs, ROOT, { now: () => 2 });
    await reopened.listSongs();
    expect(readSettings(fs, ROOT).helper.enabled).toBe(true);
  });

  it('song demos: off by default, on only for a real true, and only a listed Lyria model (#183)', () => {
    expect(parseSettings('{"version":1}').music).toEqual({ enabled: false, model: 'google/lyria-3-pro-preview' });
    expect(parseSettings('{"version":1,"music":{"enabled":"yes"}}').music.enabled).toBe(false);
    expect(parseSettings('{"version":1,"music":{"enabled":true,"model":"google/lyria-4"}}').music).toEqual({ enabled: true, model: 'google/lyria-4' });
    expect(parseSettings('{"version":1,"music":{"model":"evil/model"}}').music.model).toBe('google/lyria-3-pro-preview');
  });
});
