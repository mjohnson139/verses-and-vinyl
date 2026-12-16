import { describe, expect, it } from 'vitest';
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
