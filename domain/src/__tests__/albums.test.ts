import { describe, expect, it } from 'vitest';
import {
  ALBUM_NAME_MAX,
  addAllToAlbum,
  addToAlbum,
  albumTracks,
  albumsWithSong,
  cleanAlbumName,
  createAlbum,
  deleteAlbum,
  isAlbumFile,
  isAlbumTombstone,
  isNewerAlbum,
  makeAlbumTombstone,
  moveTrack,
  nextAlbumColor,
  readAlbum,
  removeFromAlbum,
  renameAlbum,
  setAlbumColor,
  sortAlbums,
  type Album,
} from '../albums';

const ids = (...xs: string[]) => {
  let i = 0;
  return () => xs[i++] ?? `id${i}`;
};
const album = (trackIds: string[] = [], over: Partial<Album> = {}): Album => ({ id: 'a1', name: 'Road songs', color: 'pink', trackIds, updatedAt: 1, schemaVersion: 1, ...over });

describe('cleanAlbumName', () => {
  it('trims, joins spaces and cuts to 80 characters', () => {
    expect(cleanAlbumName('  Road \n  songs ')).toBe('Road songs');
    expect(cleanAlbumName('x'.repeat(100))).toHaveLength(ALBUM_NAME_MAX);
    expect(cleanAlbumName('🎵'.repeat(90))).toBe('🎵'.repeat(80));
    expect(cleanAlbumName('   ')).toBe('');
    expect(cleanAlbumName(7)).toBe('');
  });
});

describe('createAlbum', () => {
  it('makes an empty album with a clean name', () => {
    expect(createAlbum('  Blue Hours ', 50, { makeId: ids('b1') })).toEqual({ id: 'b1', name: 'Blue Hours', color: 'pink', trackIds: [], updatedAt: 50, schemaVersion: 1 });
  });
  it('takes a colour and first tracks, without repeats', () => {
    const a = createAlbum('Set', 1, { color: 'gold', trackIds: ['s1', 's2', 's1', ''], makeId: ids('b1') })!;
    expect(a.color).toBe('gold');
    expect(a.trackIds).toEqual(['s1', 's2']);
  });
  it('gives null for an empty name', () => {
    expect(createAlbum('  ', 1)).toBeNull();
  });
  it('uses pink for an unknown colour', () => {
    expect(createAlbum('Set', 1, { color: 'blue' as never })!.color).toBe('pink');
  });
});

describe('rename and colour', () => {
  it('renames, and keeps the same album for an empty or equal name', () => {
    const a = album();
    expect(renameAlbum(a, ' Night drives ').name).toBe('Night drives');
    expect(renameAlbum(a, '  ')).toBe(a);
    expect(renameAlbum(a, 'Road songs')).toBe(a);
  });
  it('sets only a known colour', () => {
    const a = album();
    expect(setAlbumColor(a, 'green').color).toBe('green');
    expect(setAlbumColor(a, 'pink')).toBe(a);
    expect(setAlbumColor(a, 'blue' as never)).toBe(a);
  });
  it('picks the least used colour next', () => {
    expect(nextAlbumColor([])).toBe('pink');
    expect(nextAlbumColor([album([], { color: 'pink' })])).toBe('violet');
    expect(nextAlbumColor(['pink', 'violet', 'gold', 'green', 'pink'].map((color) => album([], { color: color as Album['color'] })))).toBe('violet');
  });
});

describe('tracks', () => {
  it('adds at the end or at a place, once', () => {
    const a = addToAlbum(album(['s1', 's2']), 's3');
    expect(a.trackIds).toEqual(['s1', 's2', 's3']);
    expect(addToAlbum(a, 's0', 0).trackIds).toEqual(['s0', 's1', 's2', 's3']);
    expect(addToAlbum(a, 's9', 99).trackIds.at(-1)).toBe('s9');
    expect(addToAlbum(a, 's2')).toBe(a);
    expect(addToAlbum(a, '')).toBe(a);
    expect(addToAlbum(a, 's8', Number.NaN).trackIds.at(-1)).toBe('s8');
  });
  it('adds many in order, skipping songs already on it', () => {
    expect(addAllToAlbum(album(['s2']), ['s1', 's2', 's3']).trackIds).toEqual(['s2', 's1', 's3']);
  });
  it('removes a track, and keeps the album when the song is not on it', () => {
    const a = album(['s1', 's2']);
    expect(removeFromAlbum(a, 's1').trackIds).toEqual(['s2']);
    expect(removeFromAlbum(a, 'x')).toBe(a);
  });
  it('moves a track', () => {
    const a = album(['s1', 's2', 's3', 's4']);
    expect(moveTrack(a, 0, 2).trackIds).toEqual(['s2', 's3', 's1', 's4']);
    expect(moveTrack(a, 3, 0).trackIds).toEqual(['s4', 's1', 's2', 's3']);
    expect(moveTrack(a, 1, 99).trackIds).toEqual(['s1', 's3', 's4', 's2']);
    expect(moveTrack(a, 1, 1)).toBe(a);
    expect(moveTrack(a, -1, 0)).toBe(a);
    expect(moveTrack(a, 4, 0)).toBe(a);
    expect(moveTrack(a, 0.5, 0)).toBe(a);
    expect(moveTrack(a, 2, Number.NaN)).toBe(a);
  });
});

describe('lists of albums', () => {
  const a = album(['s1', 's2'], { id: 'a', name: 'beta' });
  const b = album(['s2'], { id: 'b', name: 'Alpha' });
  it('deletes one album and no other', () => {
    expect(deleteAlbum([a, b], 'a')).toEqual([b]);
    expect(deleteAlbum([a, b], 'zz')).toEqual([a, b]);
  });
  it('shows the tracks that exist, in order', () => {
    const songs = [{ id: 's2', title: 'Two' }, { id: 's1', title: 'One' }];
    expect(albumTracks(album(['s1', 'gone', 's2']), songs).map((s) => s.id)).toEqual(['s1', 's2']);
  });
  it('finds the albums with a song', () => {
    expect(albumsWithSong([a, b], 's2').map((x) => x.id)).toEqual(['a', 'b']);
    expect(albumsWithSong([a, b], 's1').map((x) => x.id)).toEqual(['a']);
  });
  it('sorts by name, case ignored', () => {
    expect(sortAlbums([a, b]).map((x) => x.name)).toEqual(['Alpha', 'beta']);
  });
});

describe('readAlbum', () => {
  it('reads a good file as it is', () => {
    const a = album(['s1']);
    expect(readAlbum(JSON.parse(JSON.stringify(a)))).toEqual(a);
  });
  it('heals bad fields', () => {
    expect(readAlbum({ id: 'a', name: 5, color: 'blue', trackIds: ['s1', 3, 's1', ''], updatedAt: 'x' })).toEqual({
      id: 'a',
      name: 'Untitled album',
      color: 'pink',
      trackIds: ['s1'],
      updatedAt: 0,
      schemaVersion: 1,
    });
  });
  it('gives null with no id, for junk, or from a newer app', () => {
    expect(readAlbum({ name: 'x' })).toBeNull();
    expect(readAlbum({ id: '../songs/a', trackIds: [] })).toBeNull();
    expect(readAlbum(null)).toBeNull();
    expect(readAlbum([])).toBeNull();
    expect(readAlbum('x')).toBeNull();
    expect(readAlbum({ id: 'a', schemaVersion: 2 })).toBeNull();
    expect(isNewerAlbum({ id: 'a', schemaVersion: 2 })).toBe(true);
    expect(isNewerAlbum({ id: 'a', schemaVersion: 1 })).toBe(false);
    expect(isNewerAlbum({ name: 'x' })).toBe(false);
    expect(isNewerAlbum(null)).toBe(false);
  });
});

describe('album tombstones and files', () => {
  it('makes a tombstone and knows one', () => {
    const t = makeAlbumTombstone('a1', 9);
    expect(t).toEqual({ id: 'a1', deleted: true, updatedAt: 9, schemaVersion: 1 });
    expect(isAlbumTombstone(t)).toBe(true);
    expect(isAlbumTombstone(album())).toBe(false);
    expect(isAlbumTombstone({ deleted: true })).toBe(false);
    expect(isAlbumTombstone(null)).toBe(false);
  });
  it('readAlbum gives null for a tombstone, not "Untitled album"', () => {
    expect(readAlbum(makeAlbumTombstone('a1', 9))).toBeNull();
  });
  it('tells an album file from a song file', () => {
    expect(isAlbumFile(album(['x']))).toBe(true);
    expect(isAlbumFile({ id: 'a', trackIds: [] })).toBe(true);
    expect(isAlbumFile({ id: 'a', trackIds: [], sections: {} })).toBe(false);
    expect(isAlbumFile({ id: 'a', sections: {} })).toBe(false);
    expect(isAlbumFile({ id: 'a', trackIds: 'x' })).toBe(false);
    expect(isAlbumFile([])).toBe(false);
    expect(isAlbumFile(null)).toBe(false);
  });
});
