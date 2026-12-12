import { describe, expect, it } from 'vitest';
import { ALBUM_NAME_MAX, addToAlbum, createAlbum, deleteAlbum, moveTrack, readAlbum, removeFromAlbum, renameAlbum, setAlbumColor, ALBUM_COLORS, type Album } from '../albums';

/** Epic #136 R1: no album edit deletes a song, and every album stays valid. */
const RUNS = 1000;
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const int = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: Rand, xs: readonly T[]): T => xs[int(r, 0, xs.length - 1)]!;
const NAMES = ['Road songs', '  ', 'x'.repeat(120), 'Blue 🎵 Hours', '', 'Set for Friday'];

interface Library {
  songs: { id: string; title: string }[];
  albums: Album[];
}

function step(r: Rand, lib: Library, n: number): Library {
  const songIds = [...lib.songs.map((s) => s.id), 'missing'];
  const op = int(r, 0, 6);
  if (op === 0 || !lib.albums.length) {
    const a = createAlbum(pick(r, NAMES), n, { makeId: () => `a${n}`, color: pick(r, ALBUM_COLORS) });
    return a ? { ...lib, albums: [...lib.albums, a] } : lib;
  }
  const i = int(r, 0, lib.albums.length - 1);
  const a = lib.albums[i]!;
  const put = (next: Album) => ({ ...lib, albums: lib.albums.map((x, j) => (j === i ? next : x)) });
  if (op === 1) return put(addToAlbum(a, pick(r, songIds), r() < 0.5 ? undefined : int(r, -2, 12)));
  if (op === 2) return put(removeFromAlbum(a, pick(r, songIds)));
  if (op === 3) return put(moveTrack(a, int(r, -1, a.trackIds.length), int(r, -2, a.trackIds.length + 2)));
  if (op === 4) return put(renameAlbum(a, pick(r, NAMES)));
  if (op === 5) return put(setAlbumColor(a, pick(r, ALBUM_COLORS)));
  return { ...lib, albums: deleteAlbum(lib.albums, a.id) };
}

describe('album edits (property)', () => {
  it(`never delete or change a song, and keep albums valid, in ${RUNS} runs`, () => {
    for (let run = 0; run < RUNS; run++) {
      const r = mulberry32(run + 1);
      const songs = Array.from({ length: int(r, 0, 8) }, (_, k) => ({ id: `s${k}`, title: `Song ${k}` }));
      const before = JSON.stringify(songs);
      let lib: Library = { songs, albums: [] };
      const steps = int(r, 1, 30);
      for (let n = 0; n < steps; n++) {
        const prev = lib;
        lib = step(r, lib, n);
        // An edit only ever drops tracks of the album it names, or one whole album; every other album keeps every track.
        const removed = prev.albums.filter((a) => !lib.albums.some((b) => b.id === a.id));
        expect(removed.length).toBeLessThanOrEqual(1);
        const changed = lib.albums.filter((b) => prev.albums.find((a) => a.id === b.id) !== b);
        expect(changed.length + removed.length).toBeLessThanOrEqual(1);
        // Every song is still reachable: All songs comes from the song list, which no album edit receives.
        expect(lib.songs).toBe(songs);
      }
      expect(JSON.stringify(lib.songs)).toBe(before);
      for (const a of lib.albums) {
        expect(new Set(a.trackIds).size).toBe(a.trackIds.length);
        expect(a.name.length).toBeGreaterThan(0);
        expect(Array.from(a.name).length).toBeLessThanOrEqual(ALBUM_NAME_MAX);
        expect(readAlbum(JSON.parse(JSON.stringify(a)))).toEqual(a);
      }
    }
  });

  it('keeps the same tracks when they move', () => {
    for (let run = 0; run < RUNS; run++) {
      const r = mulberry32(run + 5000);
      const a = createAlbum('Set', 0, { makeId: () => 'a', trackIds: Array.from({ length: int(r, 0, 10) }, (_, k) => `s${k}`) })!;
      const moved = moveTrack(a, int(r, -1, 11), int(r, -3, 13));
      expect([...moved.trackIds].sort()).toEqual([...a.trackIds].sort());
    }
  });
});
