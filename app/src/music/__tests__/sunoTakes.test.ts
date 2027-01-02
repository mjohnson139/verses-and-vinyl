import { describe, expect, it } from 'vitest';
import { createMemoryKeyStore } from '../../helper/keyStore';
import { SUNO_MODEL } from '../../helper/settings';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { beforeOf } from '../demoLibrary';
import { createDemoStore, createMemoryDemoFiles, isKept } from '../demoStore';
import { modelsFor, usableModel } from '../lyria';
import { createMusicState, musicEnabled } from '../musicState';

const take = (id: string, n: number, at = 5) => ({ id, at, model: SUNO_MODEL, suno: { clipId: id, take: n, status: 'making' as const } });

describe('Suno takes in the demo store (#242)', () => {
  it('lists a take before it has audio, take 1 first, and after the app starts again', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.saveTake('s1', take('b', 2));
    store.saveTake('s1', take('a', 1));
    store.save('s1', new Uint8Array(9), { id: 'old', at: 1, model: 'm', mime: 'audio/mpeg', ext: 'mp3' });
    const list = createDemoStore(files, '/r').list('s1');
    expect(list.map((d) => d.id)).toEqual(['a', 'b', 'old']);
    expect(list.map(isKept)).toEqual([false, false, true]);
    // The second take has the same settings, so "what changed" compares both with the demo before the pair.
    expect(beforeOf(list, 0)?.id).toBe('old');
    expect(beforeOf(list, 1)?.id).toBe('old');
  });

  it('updates a take, and tells listeners only for a real change', () => {
    const store = createDemoStore(createMemoryDemoFiles(), '/r');
    store.saveTake('s1', take('a', 1));
    const v = store.version();
    store.updateTake('s1', 'a', { status: 'ready', duration: 100 });
    store.updateTake('s1', 'a', { status: 'ready', duration: 100 });
    store.updateTake('s1', 'gone', { status: 'ready' });
    expect(store.version()).toBe(v + 1);
    expect(store.list('s1')[0]!.suno).toMatchObject({ status: 'ready', duration: 100 });
  });

  it('keeps the audio; a deleted take is not brought back; a lost file plays from Suno again', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.saveTake('s1', take('a', 1));
    expect(store.keepTake('s1', 'a', new Uint8Array(20), { mime: 'audio/mpeg', ext: 'mp3' })).toBe(true);
    expect(store.list('s1')[0]).toMatchObject({ file: 'a.mp3', bytes: 20 });
    files.remove('/r/demos/s1/a.mp3');
    expect(store.list('s1')[0]).toMatchObject({ file: '', bytes: 0 });
    store.remove(store.list('s1')[0]!);
    expect(store.keepTake('s1', 'a', new Uint8Array(20), { mime: 'audio/mpeg', ext: 'mp3' })).toBe(false);
    expect(files.list('/r/demos/s1')).toEqual([]);
  });
});

describe('a kill or a full disk never loses a take (S8)', () => {
  it('reads a record that a kill left under its temp name, and Delete removes it', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.saveTake('s1', take('a', 1));
    files.move('/r/demos/s1/a.json', '/r/demos/s1/a.json.tmp');
    expect(store.list('s1').map((d) => d.id)).toEqual(['a']);
    store.updateTake('s1', 'a', { status: 'ready' });
    expect(store.list('s1')).toHaveLength(1);
    store.remove(store.list('s1')[0]!);
    expect(files.list('/r/demos/s1')).toEqual([]);
  });

  it('a Keep that cannot write the record keeps the take, and Delete leaves no audio', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.saveTake('s1', take('a', 1));
    const write = files.writeText;
    files.writeText = () => {
      throw new Error('full');
    };
    expect(() => store.keepTake('s1', 'a', new Uint8Array(20), { mime: 'audio/mpeg', ext: 'mp3' })).toThrow();
    files.writeText = write;
    expect(store.list('s1')).toMatchObject([{ id: 'a', file: '' }]);
    store.remove(store.list('s1')[0]!);
    expect(files.list('/r/demos/s1')).toEqual([]);
  });
});

describe('which models a songwriter can use (#242)', () => {
  it('Suno works with no OpenRouter key, and off means off', async () => {
    const music = createMusicState({ fs: createFakeFs().fs, root: '/d', keys: createMemoryKeyStore() });
    music.setSuno(true);
    expect(musicEnabled(music.getSnapshot())).toBe(false);
    music.setEnabled(true);
    expect(musicEnabled(music.getSnapshot())).toBe(true);
    music.setSuno(false);
    expect(musicEnabled(music.getSnapshot())).toBe(false);
  });

  it('offers only what is connected', () => {
    const only = modelsFor({ hasKey: false, suno: true }).map((m) => m.id);
    expect(only).toContain(SUNO_MODEL);
    expect(only.some((m) => m.startsWith('google/'))).toBe(false);
    expect(modelsFor({ hasKey: true, suno: false }).map((m) => m.id)).not.toContain(SUNO_MODEL);
    expect(usableModel('google/lyria-4', { hasKey: false, suno: true }).id).toBe(SUNO_MODEL);
    expect(usableModel(SUNO_MODEL, { hasKey: true, suno: false }).id).not.toBe(SUNO_MODEL);
  });
});
