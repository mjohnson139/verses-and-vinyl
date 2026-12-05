import { describe, expect, it } from 'vitest';
import { deleteOccurrence, moveOccurrence } from '../arrange';
import { SCHEMA_VERSION } from '../song';
import { parseStoredSong } from '../stored';
import type { LyricLine, Section, SectionKind, Song } from '../types';

/** Epic rubric R1: arranging never loses words, and survives save and reload. */
const RUNS = 1000;
const KINDS: SectionKind[] = ['verse', 'chorus', 'bridge', 'intro', 'outro', 'custom'];
const WORDS = ['🎵 la', 'moon', 'river', 'hello', 'night', 'ça va', 'la la', ''];
const SYMBOLS = ['G', 'Am', 'C/E', 'F#m7', 'D'];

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

function randomSong(r: Rand, seed: number): Song {
  const sections: Record<string, Section> = {};
  const sectionIds: string[] = [];
  const sectionCount = int(r, 1, 6);
  for (let s = 0; s < sectionCount; s++) {
    const id = `s${s}`;
    sectionIds.push(id);
    const lines: LyricLine[] = [];
    const lineCount = int(r, 0, 3);
    for (let l = 0; l < lineCount; l++) {
      const text = `${pick(r, WORDS)} ${pick(r, WORDS)}`.trim();
      // One chord per letter, as a valid saved song has.
      const offsets = new Set(Array.from({ length: int(r, 0, 3) }, () => int(r, 0, text.length)));
      const chords = [...offsets].map((offset, c) => ({ id: `${id}l${l}c${c}`, symbol: pick(r, SYMBOLS), offset }));
      lines.push({ id: `${id}l${l}`, text, chords });
    }
    sections[id] = { id, kind: pick(r, KINDS), name: `Part ${s}`, lines };
  }
  const arrangement = Array.from({ length: int(r, 1, 8) }, (_, i) => ({ id: `o${i}`, sectionId: pick(r, sectionIds) }));
  return { id: `song${seed}`, title: `Song ${seed}`, sections, arrangement, key: '', bpm: null, updatedAt: seed, schemaVersion: SCHEMA_VERSION };
}

const occIds = (s: Song) => s.arrangement.map((o) => o.id);

/** Applies 1-20 random moves or deletes; returns the song and the occurrences deleted. */
function scramble(r: Rand, start: Song, ops: ('move' | 'delete')[]) {
  let song = start;
  const deleted: string[] = [];
  const opCount = int(r, 1, 20);
  for (let k = 0; k < opCount; k++) {
    if (song.arrangement.length === 0) break;
    const id = pick(r, occIds(song));
    const op = pick(r, ops);
    if (op === 'move') song = moveOccurrence(song, id, pick(r, [-1, 1] as const));
    else {
      const res = deleteOccurrence(song, id)!;
      song = res.song;
      deleted.push(id);
    }
  }
  return { song, deleted };
}

function check(seed: number, original: Song, after: Song, deleted: string[]) {
  const at = `seed ${seed}`;
  // (a) deleting and moving never touch content
  expect(after.sections, at).toEqual(original.sections);
  // (b) the arrangement is the original minus the deleted, with no duplicates
  const left = occIds(after);
  expect(new Set(left).size, at).toBe(left.length);
  expect(left.slice().sort(), at).toEqual(occIds(original).filter((id) => !deleted.includes(id)).sort());
  // (d) save and reload
  expect(parseStoredSong(JSON.stringify(after), after.id), at).toEqual({ ok: true, value: after, repaired: false });
}

describe('arrange property tests (R1)', () => {
  it('moving keeps every word, chord and part, and survives save and reload', () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const r = mulberry32(seed);
      const original = randomSong(r, seed);
      const { song, deleted } = scramble(r, original, ['move']);
      check(seed, original, song, deleted);
      // (c) a move and its opposite restore the order
      const id = pick(r, occIds(song));
      const dir = pick(r, [-1, 1] as const);
      const once = moveOccurrence(song, id, dir);
      if (once !== song) expect(moveOccurrence(once, id, dir === 1 ? -1 : 1).arrangement, `seed ${seed}`).toEqual(song.arrangement);
    }
  });

  it('deleting keeps every word, chord and part, and survives save and reload', () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const r = mulberry32(seed);
      const original = randomSong(r, seed);
      const { song, deleted } = scramble(r, original, ['move', 'delete', 'delete']);
      check(seed, original, song, deleted);
    }
  });
});
