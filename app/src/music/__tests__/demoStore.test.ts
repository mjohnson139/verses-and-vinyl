import { describe, expect, it } from 'vitest';
import { demoSoundOf, songWithBand } from '@verses-and-vinyl/domain';
import { createDemoStore, createMemoryDemoFiles, parseDemoInfo } from '../demoStore';

const bytes = new Uint8Array([1, 2, 3, 4]);
const meta = (id: string, at: number) => ({ id, at, model: 'google/lyria-4', mime: 'audio/mpeg', ext: 'mp3' });

describe('demo store (#183)', () => {
  it('saves the audio, then its record, and lists newest first', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.save('s1', bytes, meta('d1', 1));
    store.save('s1', bytes, meta('d2', 2));
    expect(store.list('s1').map((d) => d.id)).toEqual(['d2', 'd1']);
    expect([...files.bytesAt('/r/demos/s1/d1.mp3')!]).toEqual([1, 2, 3, 4]);
    expect(store.list('s2')).toEqual([]);
  });

  it('a record without its audio, or audio without a record, is not a demo (R6)', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    // A kill after the audio and before the record: no record, so nothing is listed.
    files.mkdirp('/r/demos/s1');
    files.writeBytes('/r/demos/s1/d1.mp3', bytes);
    expect(store.list('s1')).toEqual([]);
    const d = store.save('s1', bytes, meta('d2', 2));
    files.remove('/r/demos/s1/d2.mp3');
    expect(store.list('s1')).toEqual([]);
    expect(d.file).toBe('d2.mp3');
  });

  it('remove deletes both files, and prune removes the demos of songs that are gone (R7)', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    const d = store.save('s1', bytes, meta('d1', 1));
    store.save('gone', bytes, meta('d2', 1));
    store.remove(d);
    expect(files.bytesAt('/r/demos/s1/d1.mp3')).toBeUndefined();
    expect(files.readText('/r/demos/s1/d1.json')).toBeNull();
    // Only a deleted song (a tombstone) loses its demos; a song that is only missing from the list keeps them.
    store.save('newer', bytes, meta('d3', 1));
    expect(store.prune((id) => id === 'gone')).toBe(1);
    expect(store.list('newer')).toHaveLength(1);
    expect(store.list('gone')).toEqual([]);
    expect(files.bytesAt('/r/demos/gone/d2.mp3')).toBeUndefined();
  });

  it('the record never holds a key, and a bad record is ignored (R3)', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.save('s1', bytes, meta('d1', 1));
    const text = files.readText('/r/demos/s1/d1.json')!;
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['at', 'bytes', 'file', 'id', 'mime', 'model', 'songId']);
    expect(parseDemoInfo('{"id":"../x","songId":"s1","file":"a.mp3"}', 's1')).toBeNull();
    expect(parseDemoInfo('{"id":"d","songId":"s1","file":"../a.mp3"}', 's1')).toBeNull();
    expect(parseDemoInfo('nope', 's1')).toBeNull();
  });

  it('refuses ids that could leave the demos folder', () => {
    const store = createDemoStore(createMemoryDemoFiles(), '/r');
    expect(() => store.save('../x', bytes, meta('d', 1))).toThrow();
    expect(store.list('../x')).toEqual([]);
  });

  it('a failed write leaves no audio file, no temp file and no record (R6)', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore({ ...files, writeText: () => { throw new Error('disk full'); } }, '/r');
    expect(() => store.save('s1', bytes, meta('d1', 1))).toThrow('disk full');
    expect(files.list('/r/demos/s1')).toEqual([]);
  });
});

describe('demo store: sound settings with each demo (#208)', () => {
  const sound = { key: 'D minor', bpm: 90, sound: 'dusty soul', instruments: ['nylon guitar'], instrumental: false };

  it('R1: saves the snapshot in the record and reads it back', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.save('s1', bytes, { ...meta('d1', 1), sound });
    expect(store.list('s1')[0]!.sound).toEqual(sound);
    expect(JSON.parse(files.readText('/r/demos/s1/d1.json')!).sound).toEqual(sound);
  });

  it('R2: a record from before #208 still lists, with no snapshot', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.save('s1', bytes, meta('d1', 1));
    const d = store.list('s1')[0]!;
    expect(d.id).toBe('d1');
    expect(d.sound).toBeUndefined();
    expect(parseDemoInfo(JSON.stringify({ id: 'd2', songId: 's1', file: 'd2.mp3', sound: { key: 'nope', bpm: 'x' } }), 's1')!.sound).toEqual({
      key: '',
      bpm: null,
      sound: '',
      instruments: [],
      instrumental: false,
    });
  });

  it('R3: extra fields given to save never reach the record', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    store.save('s1', bytes, { ...meta('d1', 1), sound: { ...sound, lyrics: 'words', apiKey: 'sk-or-v1-x' } as typeof sound });
    const text = files.readText('/r/demos/s1/d1.json')!;
    expect(text).not.toContain('sk-or-v1');
    expect(text).not.toContain('words');
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['at', 'bytes', 'file', 'id', 'mime', 'model', 'songId', 'sound']);
  });
});

describe('demo store: a copy of the band with each demo (#216)', () => {
  const band = { id: 'b1', name: 'Night Bus', players: [{ name: 'Nava', instrument: 'cello', qualities: 'warm' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
  const song = { bandId: 'b1', players: [], key: 'D minor', bpm: 90 };

  it('R6: the snapshot is the band at the time of the tap; a later band edit does not change it', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    const sound = demoSoundOf(songWithBand(song, [band]), [band]);
    // The band is edited while Lyria works, before the save (and the object is changed in place, the worst case).
    band.name = 'Loft';
    band.players[0]!.instrument = 'banjo';
    store.save('s1', bytes, { ...meta('d1', 1), sound });
    const d = store.list('s1')[0]!;
    expect(d.sound!.band).toEqual({ id: 'b1', name: 'Night Bus', players: [{ name: 'Nava', instrument: 'cello', qualities: 'warm' }] });
    expect(d.sound!.instruments).toEqual(['cello (warm)']);
  });

  it('R3: extra fields in the band copy never reach the record', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    const sound = { key: '', bpm: null, sound: '', instruments: ['cello'], instrumental: false, band: { id: 'b1', name: 'N', players: [{ instrument: 'cello', apiKey: 'sk-or-v1-x' }], lyrics: 'words' } };
    store.save('s1', bytes, { ...meta('d1', 1), sound: sound as never });
    const text = files.readText('/r/demos/s1/d1.json')!;
    expect(text).not.toContain('sk-or-v1');
    expect(text).not.toContain('words');
    expect(Object.keys(JSON.parse(text).sound).sort()).toEqual(['band', 'bpm', 'instrumental', 'instruments', 'key', 'sound']);
    expect(JSON.parse(text).sound.band).toEqual({ id: 'b1', name: 'N', players: [{ instrument: 'cello' }] });
  });

  it('R6: a damaged band field is dropped, not the demo', () => {
    const d = parseDemoInfo(JSON.stringify({ id: 'd2', songId: 's1', file: 'd2.mp3', sound: { key: 'D minor', instruments: ['cello'], band: { id: 'b1', name: 42, players: 'x' } } }), 's1');
    expect(d!.id).toBe('d2');
    expect(d!.sound).toEqual({ key: 'D minor', bpm: null, sound: '', instruments: ['cello'], instrumental: false });
  });
});
