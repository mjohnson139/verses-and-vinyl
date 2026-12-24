import { describe, expect, it } from 'vitest';
import type { Album, Song } from '@verses-and-vinyl/domain';
import { createLibraryLoader, discardCommitted, NotSavedError } from '../askLibrary';
import { skippedLine, unreadableLine } from '../askModel';

const song = (id: string, updatedAt: number) => ({ id, title: id, updatedAt }) as unknown as Song;

function setup(count: number, unsaved: () => boolean = () => false) {
  const files = new Map<string, Song>(Array.from({ length: count }, (_, i) => [`s${i}`, song(`s${i}`, 1)] as [string, Song]));
  // In the index but with no readable file.
  const damaged = new Set<string>();
  const reads = { count: 0 };
  const flushes = { count: 0 };
  const loader = createLibraryLoader({
    autosave: { flushAll: async () => void flushes.count++, hasUnsaved: unsaved },
    store: {
      listSongs: async () => [...files.values()].map((s) => ({ id: s.id, updatedAt: s.updatedAt })),
      loadSong: async (id) => {
        reads.count++;
        if (damaged.has(id)) throw new Error('damaged');
        return files.get(id) ?? null;
      },
    },
  });
  const load = () => loader(() => [] as Album[]);
  return { files, damaged, reads, flushes, load };
}

describe('createLibraryLoader', () => {
  it('reads no files the second time when nothing changed (500 songs)', async () => {
    const { reads, load } = setup(500);
    expect((await load()).state.songs).toHaveLength(500);
    expect(reads.count).toBe(500);
    reads.count = 0;
    expect((await load()).state.songs).toHaveLength(500);
    expect(reads.count).toBe(0);
  });

  it('reads again only the song whose updatedAt changed', async () => {
    const { files, reads, load } = setup(5);
    await load();
    reads.count = 0;
    files.set('s2', song('s2', 2));
    const out = await load();
    expect(reads.count).toBe(1);
    expect(out.state.songs.find((s) => s.id === 's2')?.updatedAt).toBe(2);
  });

  it('throws NotSavedError when a save is still unsaved after the flush', async () => {
    const { flushes, load } = setup(2, () => true);
    await expect(load()).rejects.toBeInstanceOf(NotSavedError);
    expect(flushes.count).toBe(1);
  });

  it('counts songs that cannot be read', async () => {
    const { damaged, load } = setup(3);
    damaged.add('s1');
    const out = await load();
    expect(out.state.songs).toHaveLength(2);
    expect(out.unreadable).toBe(1);
  });
});

describe('discardCommitted', () => {
  it('forgets the unsaved copy of every song that was saved or deleted, and no other', async () => {
    const discarded: string[] = [];
    await discardCommitted({ discard: async (id) => void discarded.push(id) }, { savedSongs: ['a'], deletedSongs: ['b'], savedAlbums: ['c'], deletedAlbums: ['d'], savedBands: ['e'], deletedBands: ['f'] });
    expect(discarded.sort()).toEqual(['a', 'b']);
  });
});

describe('review lines', () => {
  it('say how many', () => {
    expect(unreadableLine(0)).toBeNull();
    expect(unreadableLine(1)).toBe('1 song could not be read');
    expect(unreadableLine(3)).toBe('3 songs could not be read');
    expect(skippedLine(1)).toBe('1 change was skipped because the song changed');
    expect(skippedLine(2)).toBe('2 changes were skipped because the song changed');
  });
});
