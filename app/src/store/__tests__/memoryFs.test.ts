import { describe, expect, it, vi } from 'vitest';
import { createMemoryFs } from '../memoryFs';

describe('memoryFs', () => {
  it('reads null when the file is missing', () => {
    expect(createMemoryFs().readText('/a/x')).toBeNull();
  });

  it('writes and reads text', () => {
    const fs = createMemoryFs();
    fs.writeText('/a/x', 'hi');
    expect(fs.readText('/a/x')).toBe('hi');
  });

  it('moves onto an existing target and removes the source', () => {
    const fs = createMemoryFs();
    fs.writeText('/a/from', 'new');
    fs.writeText('/a/to', 'old');
    fs.move('/a/from', '/a/to');
    expect(fs.readText('/a/to')).toBe('new');
    expect(fs.readText('/a/from')).toBeNull();
  });

  it('remove is a no-op on a missing file', () => {
    const fs = createMemoryFs();
    expect(() => fs.remove('/a/none')).not.toThrow();
    fs.writeText('/a/x', '1');
    fs.remove('/a/x');
    expect(fs.readText('/a/x')).toBeNull();
  });

  it('lists direct children only, without duplicates', () => {
    const fs = createMemoryFs();
    fs.writeText('/r/one.json', '1');
    fs.writeText('/r/sub/a.json', '2');
    fs.writeText('/r/sub/b.json', '3');
    fs.writeText('/rr/other.json', '4');
    expect(fs.list('/r').sort()).toEqual(['one.json', 'sub']);
    expect(fs.list('/r/sub').sort()).toEqual(['a.json', 'b.json']);
    expect(fs.list('/missing')).toEqual([]);
  });

  it('mkdirp makes an empty folder listable', () => {
    const fs = createMemoryFs();
    fs.mkdirp('/r/songs');
    expect(fs.list('/r')).toEqual(['songs']);
    expect(fs.list('/r/songs')).toEqual([]);
    fs.mkdirp('/r/songs');
    expect(fs.list('/r')).toEqual(['songs']);
  });

  it('seeds from persist.load and saves after writes', () => {
    const save = vi.fn();
    const fs = createMemoryFs({ load: () => ({ '/a/x': 'seed' }), save });
    expect(fs.readText('/a/x')).toBe('seed');
    fs.writeText('/a/y', 'v');
    expect(save).toHaveBeenLastCalledWith({ '/a/x': 'seed', '/a/y': 'v' });
    fs.remove('/a/x');
    expect(save).toHaveBeenLastCalledWith({ '/a/y': 'v' });
  });
});
