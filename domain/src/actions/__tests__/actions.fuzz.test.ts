import type { Album } from '../../albums';
import { paperPlanets } from '../../__tests__/fixtures';
import { charBoundaries } from '../../anchors';
import type { Song } from '../../types';
import { CATALOG, runCatalogAction, type AppState } from '..';

/** Epic #137 R3: no input, however wrong, throws, changes the state, or leaves it broken. */
const RUNS = 3000;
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

const album = (id: string, trackIds: string[]): Album => ({ id, name: id, color: 'pink', trackIds, updatedAt: 1, schemaVersion: 1 });
function fixture(): AppState {
  const a = { ...paperPlanets(), id: 's1' };
  const b: Song = { ...paperPlanets(), id: 's2', title: 'Second 🎵' };
  b.sections = { ...b.sections, v1: { ...b.sections.v1!, lines: [{ id: 'e1', text: 'Emoji 🎵 line', chords: [{ id: 'e1c', symbol: 'C', offset: 6 }] }] } };
  return {
    songs: [a, b],
    albums: [album('a1', ['s1', 's2']), album('a2', ['s2']), album('a3', [])],
    bands: [{ id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 }],
  };
}

/** Real ids from the state, plus some that are not there. */
function ids(state: AppState) {
  const songs = state.songs;
  const sections = songs.flatMap((s) => Object.keys(s.sections));
  const lines = songs.flatMap((s) => Object.values(s.sections).flatMap((x) => x.lines.map((l) => l.id)));
  const chords = songs.flatMap((s) => Object.values(s.sections).flatMap((x) => x.lines.flatMap((l) => l.chords.map((c) => c.id))));
  const occs = songs.flatMap((s) => s.arrangement.map((o) => o.id));
  return { songs: songs.map((s) => s.id), albums: state.albums.map((a) => a.id), bands: (state.bands ?? []).map((x) => x.id), sections, lines, chords, occs };
}

const JUNK: unknown[] = [null, undefined, 0, -1, 1.5, NaN, Infinity, '', 'x', 'x'.repeat(5000), true, [], [[]], {}, { a: { b: { c: [{}] } } }, JSON.parse('{"__proto__": {"songId": "s1"}}'), JSON.parse('{"constructor": 1}')];
const randomJunk = (r: Rand): unknown => (r() < 0.2 ? { [pick(r, ['songId', 'albumId', 'name', 'at', '__proto__'])]: pick(r, JUNK) } : pick(r, JUNK));

const NAMES = ['G', 'Em7', '[]', '  ', 'Bb', 'x'.repeat(30)];
const newChord = (r: Rand) => ({ symbol: pick(r, NAMES), ...(r() < 0.4 ? { at: int(r, -1, 8) } : {}) });
const newSections = (r: Rand) =>
  Array.from({ length: int(r, 0, 3) }, () => ({
    kind: pick(r, ['verse', 'chorus', 'bridge', 'solo']),
    ...(r() < 0.5 ? { name: pick(r, ['Hook', '  ']) } : {}),
    lines: Array.from({ length: int(r, 0, 3) }, () => ({ ...(r() < 0.6 ? { text: pick(r, TEXTS) } : {}), chords: Array.from({ length: int(r, 0, 4) }, () => newChord(r)) })),
  }));
const TEXTS = ['', 'new words', 'two\nlines', 'a\r\nb', '🎵 emoji 🎵', 'x'.repeat(50)];

/** An input that is the right shape, with ids that may not exist and values that may be wrong. */
function shaped(r: Rand, name: string, state: AppState): Record<string, unknown> {
  const id = ids(state);
  const any = (xs: string[]) => (r() < 0.25 || !xs.length ? pick(r, ['missing', '', 'constructor']) : pick(r, xs));
  const wrong = () => pick(r, JUNK);
  const field = (good: () => unknown) => (r() < 0.15 ? wrong() : good());
  const base: Record<string, () => unknown> = {
    songId: () => any(id.songs), albumId: () => any(id.albums), sectionId: () => any(id.sections), lineId: () => any(id.lines), afterLineId: () => any(id.lines),
    chordId: () => any(id.chords), occurrenceId: () => any(id.occs), title: () => pick(r, TEXTS), key: () => pick(r, ['', 'G major', 'E minor', 'H minor']),
    bpm: () => pick(r, [null, 29, 30, 120, 300, 301, 99.5]), sound: () => pick(r, TEXTS), players: () => Array.from({ length: int(r, 0, 10) }, () => (r() < 0.2 ? pick(r, TEXTS) : { instrument: pick(r, TEXTS), qualities: pick(r, TEXTS) })), bandId: () => pick(r, [null, 'b1', 'nope', 7, ...id.bands]), on: () => r() < 0.5, kind: () => pick(r, ['verse', 'chorus', 'bridge', 'solo']),
    name: () => pick(r, ['Road', '  ', 'x'.repeat(100), 'Pre-chorus']), delta: () => pick(r, [-1, 1, 0, 2]), dir: () => pick(r, [-1, 1, 0]),
    text: () => pick(r, TEXTS), at: () => int(r, -2, 60), offset: () => int(r, -2, 60), symbol: () => pick(r, NAMES), color: () => pick(r, ['pink', 'gold', 'red']),
    sections: () => newSections(r), songIds: () => Array.from({ length: int(r, 0, 3) }, () => any(id.songs)), to: () => int(r, -2, 5),
    capo: () => pick(r, [null, 0, 3, 12]), meter: () => pick(r, [null, '4/4', 'x']), writer: () => pick(r, [null, ...TEXTS]), copyright: () => pick(r, [null, ...TEXTS]), playNote: () => pick(r, [null, ...TEXTS]),
    bars: () => pick(r, ['', '| G | C(2) D(2) | x2', '| hello |', '|']), seconds: () => pick(r, [null, 0, 63.5, -1, 9000]),
  };
  const props = Object.keys(CATALOG.find((a) => a.name === name)!.input.properties ?? {});
  const out: Record<string, unknown> = {};
  for (const p of props) if (r() < 0.9) out[p] = field(base[p]!);
  if (r() < 0.05) out[pick(r, ['extra', '__proto__'])] = 1;
  return out;
}

/** Inputs that should pass: built from the state with offsets on character boundaries. */
function valid(r: Rand, name: string, state: AppState): Record<string, unknown> {
  if (!state.songs.length) return name === 'newSong' ? { title: 'Again' } : { songId: 'missing', albumId: 'missing' };
  const song = pick(r, state.songs);
  const section = pick(r, Object.values(song.sections));
  const line = pick(r, section.lines);
  const chord = line.chords.length ? pick(r, line.chords) : undefined;
  const album = state.albums.length ? pick(r, state.albums) : undefined;
  const other = pick(r, state.songs);
  const occ = song.arrangement.length ? pick(r, song.arrangement) : undefined;
  const L = { songId: song.id, sectionId: section.id, lineId: line.id };
  const A = { albumId: album?.id };
  const spot = pick(r, charBoundaries(line.text));
  const by: Record<string, Record<string, unknown>> = {
    newSong: { title: pick(r, TEXTS), key: 'D major', bpm: 90, sections: [{ kind: 'verse', lines: [{ chords: [{ symbol: 'G' }, { symbol: 'C' }] }, { text: 'la la', chords: [{ symbol: 'Em' }] }] }] },
    // Each run copies the whole state, so a full list stops growing: blank text is refused.
    importSong: state.songs.length > 8 ? { text: ' ' } : { text: pick(r, ['[Verse 1]\nHey', '{soc}\n[G]La\n{eoc}', 'G  C\nLa la', '| G | C |']), sound: pick(r, TEXTS) },
    setSongInfo: { songId: song.id, capo: pick(r, [null, 2]), meter: pick(r, [null, '6/8']), playNote: pick(r, TEXTS) },
    setBars: { songId: song.id, sectionId: section.id, bars: pick(r, ['', '| G | C(2) D(2) |']), playNote: pick(r, TEXTS) },
    setStartTime: { songId: song.id, occurrenceId: occ?.id, seconds: pick(r, [null, 12.5]) },
    renameSong: { songId: song.id, title: pick(r, TEXTS) }, deleteSong: { songId: song.id }, setKey: { songId: song.id, key: pick(r, ['', 'A minor']) },
    setTempo: { songId: song.id, bpm: pick(r, [null, 60]) }, setSound: { songId: song.id, sound: pick(r, TEXTS) }, setInstrumental: { songId: song.id, on: r() < 0.5 },
    setPlayers: { songId: song.id, players: Array.from({ length: int(r, 0, 4) }, () => ({ instrument: pick(r, ['nylon guitar', '', ' brushed drums ']), qualities: pick(r, ['warm', '']) })) },
    setBand: { songId: song.id, bandId: r() < 0.5 ? null : state.bands?.[0]?.id ?? null },
    createBand: { name: pick(r, ['Porch', 'Attic']), players: [{ instrument: pick(r, ['cello', '']) }], songId: r() < 0.5 ? song.id : undefined },
    renameBand: { bandId: state.bands?.[0]?.id, name: pick(r, ['Attic', 'Loft']) },
    setBandPlayers: { bandId: state.bands?.[0]?.id, players: Array.from({ length: int(r, 0, 3) }, () => ({ instrument: pick(r, ['cello', '']), qualities: pick(r, ['warm', '']) })) },
    deleteBand: { bandId: state.bands?.[0]?.id },
    addSection: { songId: song.id, kind: pick(r, ['verse', 'chorus', 'bridge', 'custom']), name: pick(r, ['', 'Mid']) }, repeatChorus: { songId: song.id },
    moveSection: { songId: song.id, occurrenceId: occ?.id, delta: pick(r, [-1, 1]) }, removeSection: { songId: song.id, occurrenceId: occ?.id },
    unlinkSection: { songId: song.id, occurrenceId: occ?.id }, renameSection: { songId: song.id, sectionId: section.id, name: pick(r, ['Verse 9', 'Hook']) },
    setLineText: { ...L, text: pick(r, TEXTS) }, addLine: { songId: song.id, sectionId: section.id, afterLineId: r() < 0.5 ? line.id : undefined, text: pick(r, TEXTS) },
    splitLine: { ...L, at: spot }, joinLine: L, placeChord: { ...L, offset: spot, symbol: pick(r, NAMES) },
    changeChord: { ...L, chordId: chord?.id, symbol: pick(r, NAMES) }, nudgeChord: { ...L, chordId: chord?.id, dir: pick(r, [-1, 1]) }, removeChord: { ...L, chordId: chord?.id },
    createAlbum: { name: pick(r, ['Road', 'Set']), songIds: [other.id] }, renameAlbum: { ...A, name: pick(r, ['Best', 'Live']) }, setAlbumColor: { ...A, color: pick(r, ['gold', 'green']) },
    addToAlbum: { ...A, songIds: [song.id, other.id], at: r() < 0.5 ? int(r, 0, 4) : undefined },
    removeFromAlbum: { ...A, songId: album?.trackIds[0] }, moveTrack: { ...A, songId: album?.trackIds[0], to: int(r, 0, 3) }, deleteAlbum: A,
  };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(by[name]!)) if (v !== undefined) out[k] = v;
  return out;
}

/** The structure every state must keep. */
function expectSound(state: AppState) {
  const songIds = new Set(state.songs.map((s) => s.id));
  expect(songIds.size).toBe(state.songs.length);
  for (const s of state.songs) {
    for (const o of s.arrangement) expect(Object.prototype.hasOwnProperty.call(s.sections, o.sectionId)).toBe(true);
    for (const sec of Object.values(s.sections)) {
      for (const l of sec.lines) {
        const offsets = l.chords.map((c) => c.offset);
        expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
        for (const c of l.chords) {
          expect(c.offset).toBeGreaterThanOrEqual(0);
          expect(c.offset).toBeLessThanOrEqual(l.text.length);
        }
      }
    }
  }
  for (const a of state.albums) {
    expect(new Set(a.trackIds).size).toBe(a.trackIds.length);
    for (const t of a.trackIds) expect(songIds.has(t)).toBe(true);
  }
}

/** Every changed song or album is stamped with `now`; one the input does not name stays `===`. */
function expectStamped(before: AppState, after: AppState, raw: unknown, now: number) {
  const named = new Set<unknown>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') named.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(raw);
  for (const [list, key] of [['songs', 'songs'], ['albums', 'albums'], ['bands', 'bands']] as const) {
    for (const item of (after[key] ?? []) as { id: string; updatedAt: number }[]) {
      const old = ((before[list] ?? []) as { id: string }[]).find((x) => x.id === item.id);
      if (old === undefined || old === item) continue;
      expect(item.updatedAt).toBe(now);
    }
  }
  // Songs and albums that the input does not name stay the same objects, unless deleting a song took it off an album.
  const deletes = after.songs.length < before.songs.length;
  // A band delete also changes the songs that used the band.
  const gone = new Set((before.bands ?? []).filter((b) => !(after.bands ?? []).some((x) => x.id === b.id)).map((b) => b.id));
  for (const song of after.songs) {
    const old = before.songs.find((x) => x.id === song.id);
    if (old && !named.has(song.id) && !(old.bandId && gone.has(old.bandId))) expect(song).toBe(old);
  }
  for (const album of after.albums) {
    const old = before.albums.find((x) => x.id === album.id);
    if (old && !named.has(album.id) && !deletes) expect(album).toBe(old);
  }
}

describe('catalog fuzz', () => {
  it(`survives ${RUNS} random actions without a throw, a mutation or a broken state`, () => {
    const r = mulberry32(137);
    const names = CATALOG.map((a) => a.name);
    let state = fixture();
    let accepted = 0;
    const seen = new Set<string>();
    let n = 0;
    for (let run = 0; run < RUNS; run++) {
      const roll = r();
      const name = roll < 0.05 ? pick(r, ['nope', '', '__proto__', 'toString']) : pick(r, names);
      const raw = roll < 0.05 || roll < 0.2 ? randomJunk(r) : roll < 0.45 ? shaped(r, name, state) : valid(r, name, state);
      const clone = structuredClone(state);
      const result = runCatalogAction(state, name, raw, { now: 10_000 + run, makeId: () => `f${++n}` });
      expect(state).toEqual(clone);
      if (!result.ok) {
        expect(result.reason.length).toBeGreaterThan(0);
        continue;
      }
      accepted++;
      seen.add(name);
      expectSound(result.state);
      expectStamped(state, result.state, raw, 10_000 + run);
      state = result.state;
    }
    expect(accepted).toBeGreaterThan(RUNS / 4);
    expect([...names].filter((n) => !seen.has(n))).toEqual([]);
    // 3000 runs take 2 to 4 s on a normal CI runner and took 16 s on a slow one. The default limit of 5 s measures the runner.
  }, 60_000);

  it('never throws from validate on odd raw values', () => {
    const state = fixture();
    const huge = 'x'.repeat(1_000_000);
    const deep: Record<string, unknown> = {};
    let cur = deep;
    for (let i = 0; i < 2000; i++) cur = (cur.a = {}) as Record<string, unknown>;
    for (const a of CATALOG) {
      for (const raw of [...JUNK, huge, deep, { songId: huge }, Object.create(null), [huge]]) {
        expect(() => a.validate(raw, state)).not.toThrow();
        if (a.name !== 'newSong') expect(a.validate(raw, state).ok).toBe(false);
      }
    }
  });
});
