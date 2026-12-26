import { createSong } from '@verses-and-vinyl/domain';
import type { Band, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { stepOnto } from '../../helper/askFlow';
import type { SongEntry } from '../../store';
import { songsOfBand, stepKeepingPlayers, withoutDeletedBand } from '../deletedBands';

const players = [{ instrument: 'banjo' }];
const porch: Band = { id: 'b1', name: 'The Porch', players, createdAt: 1, updatedAt: 1, schemaVersion: 1 };
const linked = (extra: Partial<Song> = {}): Song => ({ ...createSong(5), id: 's1', bandId: 'b1', ...extra });
const deleted = new Map([['b1', players]]);

describe('withoutDeletedBand', () => {
  it('drops the link to a deleted band, and gives a song with no players the band’s, with the same time', () => {
    const out = withoutDeletedBand(linked(), [], deleted);
    expect(out).not.toHaveProperty('bandId');
    expect(out).toMatchObject({ players, updatedAt: 5 });
  });

  it('keeps the song’s own players, and drops the link when the band’s players are not known', () => {
    expect(withoutDeletedBand(linked({ players: [{ instrument: 'cello' }] }), [], deleted).players).toEqual([{ instrument: 'cello' }]);
    const bare = withoutDeletedBand(linked(), [], new Map([['b1', []]]));
    expect(bare).not.toHaveProperty('bandId');
    expect(bare).not.toHaveProperty('players');
  });

  it('leaves a live band, and a band not known to be deleted', () => {
    const song = linked();
    expect(withoutDeletedBand(song, [porch], deleted)).toBe(song);
    expect(withoutDeletedBand(song, [], new Map())).toBe(song);
  });
});

it('Ask Undo after a band delete gives the players, not the deleted band', () => {
  const before = linked({ updatedAt: 1 });
  const after: Song = { ...createSong(2), id: 's1' };
  const step = stepKeepingPlayers({ before: { songs: [before], albums: [] }, after: { songs: [after], albums: [] } }, 'b1', [porch]);
  const [song] = stepOnto({ songs: [after], albums: [] }, step, 'undo').songs;
  expect(song).not.toHaveProperty('bandId');
  expect(song).toMatchObject({ players, updatedAt: 1 });
});

describe('songsOfBand', () => {
  const entry = (id: string, bandId?: string): SongEntry => ({ id, title: id, updatedAt: 1, ...(bandId ? { bandId } : {}) });
  const files: Record<string, Song> = { s1: linked(), s2: linked({ id: 's2' }) };
  const store = (entries: SongEntry[]) => ({ rescan: async () => entries, loadSong: async (id: string) => files[id] ?? null });

  it('reads the songs the rescan finds, and takes the open song as it is now', async () => {
    const found = store([entry('s1', 'b1'), entry('s2', 'b1'), entry('s3')]);
    expect((await songsOfBand(found, 'b1', () => null)).map((s) => s.id)).toEqual(['s1', 's2']);
    const open = linked({ title: 'newer' });
    expect(await songsOfBand(found, 'b1', () => open)).toEqual([files.s2, open]);
    expect((await songsOfBand(found, 'b1', () => ({ ...createSong(1), id: 's2' }))).map((s) => s.id)).toEqual(['s1']);
  });

  it('throws when a song of the band cannot be read', async () => {
    await expect(songsOfBand(store([entry('gone', 'b1')]), 'b1', () => null)).rejects.toThrow();
  });
});
