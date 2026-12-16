import { describe, expect, it } from 'vitest';
import { createMemoryKeyStore } from '../../helper/keyStore';
import { createHelperState } from '../../helper/helperState';
import { readSettings } from '../../helper/settings';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { createMusicState, musicEnabled } from '../musicState';

const ROOT = '/data';
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('music state (#183)', () => {
  it('is off with no key, and on only with the switch and an OpenRouter key (R1)', async () => {
    const { fs } = createFakeFs();
    const keys = createMemoryKeyStore();
    const music = createMusicState({ fs, root: ROOT, keys });
    await tick();
    expect(musicEnabled(music.getSnapshot())).toBe(false);
    music.setEnabled(true);
    expect(musicEnabled(music.getSnapshot())).toBe(false);
    await keys.set('anthropic', 'a'.repeat(30));
    await music.refreshKey();
    expect(musicEnabled(music.getSnapshot())).toBe(false);
    await keys.set('openrouter', 'o'.repeat(30));
    await music.refreshKey();
    expect(musicEnabled(music.getSnapshot())).toBe(true);
    music.setEnabled(false);
    expect(musicEnabled(music.getSnapshot())).toBe(false);
  });

  it('the helper and the music settings never write over each other', async () => {
    const { fs } = createFakeFs();
    const keys = createMemoryKeyStore();
    const helper = createHelperState({ fs, root: ROOT, keys });
    const music = createMusicState({ fs, root: ROOT, keys });
    music.setEnabled(true);
    music.setModel('google/lyria-4');
    helper.setEnabled(true);
    helper.setProvider('openrouter');
    expect(readSettings(fs, ROOT).music).toEqual({ enabled: true, model: 'google/lyria-4' });
    music.setModel('google/lyria-3-clip-preview');
    expect(readSettings(fs, ROOT).helper).toMatchObject({ enabled: true, provider: 'openrouter' });
    expect(music.setModel('evil/x')).toBe(false);
  });
});
