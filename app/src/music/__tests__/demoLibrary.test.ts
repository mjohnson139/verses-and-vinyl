import { describe, expect, it } from 'vitest';
import { demoCountLabel, demoCounts, groupDemos } from '../demoLibrary';
import { createDemoStore, createMemoryDemoFiles } from '../demoStore';

const bytes = new Uint8Array([1, 2, 3]);
const meta = (id: string, at: number) => ({ id, at, model: 'google/lyria-4', mime: 'audio/mpeg', ext: 'mp3' });

describe('Demos library (#185, D1)', () => {
  it('listAll gives every demo of every song, newest first', () => {
    const store = createDemoStore(createMemoryDemoFiles(), '/r');
    expect(store.listAll()).toEqual([]);
    store.save('a', bytes, meta('d1', 1));
    store.save('b', bytes, meta('d2', 3));
    store.save('a', bytes, meta('d3', 2));
    expect(store.listAll().map((d) => d.id)).toEqual(['d2', 'd3', 'd1']);
  });

  it('tells listeners after a save, a remove and a prune, and not after a prune that removed nothing', () => {
    const store = createDemoStore(createMemoryDemoFiles(), '/r');
    let calls = 0;
    const off = store.subscribe(() => calls++);
    const d = store.save('a', bytes, meta('d1', 1));
    store.save('b', bytes, meta('d2', 1));
    store.remove(d);
    expect(calls).toBe(2 + 1);
    store.prune(() => false);
    expect(calls).toBe(3);
    store.prune((id) => id === 'b');
    expect(calls).toBe(4);
    expect(store.version()).toBe(4);
    off();
    store.save('c', bytes, meta('d3', 1));
    expect(calls).toBe(4);
  });

  it('tells listeners after a remove that fails, so the screens read the files again', () => {
    const files = createMemoryDemoFiles();
    const store = createDemoStore(files, '/r');
    const d = store.save('a', bytes, meta('d1', 1));
    let calls = 0;
    store.subscribe(() => calls++);
    files.remove = () => {
      throw new Error('disk');
    };
    expect(() => store.remove(d)).toThrow('disk');
    expect(calls).toBe(1);
  });

  it('groups by song, groups and demos newest first, and leaves out songs that are not in the list', () => {
    const store = createDemoStore(createMemoryDemoFiles(), '/r');
    store.save('a', bytes, meta('a1', 1));
    store.save('b', bytes, meta('b1', 2));
    store.save('a', bytes, meta('a2', 5));
    store.save('gone', bytes, meta('g1', 9));
    const entries = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'No demos' }];
    const groups = groupDemos(store.listAll(), entries);
    expect(groups.map((g) => g.song.id)).toEqual(['a', 'b']);
    expect(groups[0]!.demos.map((d) => d.id)).toEqual(['a2', 'a1']);
    expect(groups[0]!.latest).toBe(5);
    expect(groupDemos([], entries)).toEqual([]);
  });

  it('counts demos per song', () => {
    const store = createDemoStore(createMemoryDemoFiles(), '/r');
    store.save('a', bytes, meta('a1', 1));
    store.save('a', bytes, meta('a2', 2));
    store.save('b', bytes, meta('b1', 2));
    const c = demoCounts(store.listAll());
    expect(c.get('a')).toBe(2);
    expect(c.get('b')).toBe(1);
    expect(c.get('z')).toBeUndefined();
    expect(demoCountLabel(1)).toBe('1 demo');
    expect(demoCountLabel(3)).toBe('3 demos');
  });
});
