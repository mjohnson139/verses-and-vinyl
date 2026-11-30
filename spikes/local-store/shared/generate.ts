/** Deterministic benchmark data: 200 songs shaped like the domain fixture `paperPlanets`. */
import type { ChordAnchor, LyricLine, Section, Song, Version } from '../../../domain/src/types';
import { makeVersion } from '../../../domain/src/versions';

export const SONG_COUNT = 200;
export const HEAVY_SONGS = 10; // songs that carry 60 versions
export const HEAVY_VERSIONS = 60;
export const BASE_AT = 1_700_000_000_000;

// mulberry32: tiny seeded PRNG, so every run (Node or phone) builds the same library.
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

const WORDS = ('streetlight paper planet ceiling morning river window ghost honey static velvet lonely harbour ' +
  'ember echo silver notebook summer thunder lantern whisper cinder meadow rust orbit quiet carousel pocket ' +
  'tangled yellow cassette radio midnight hum glow spin fade keep hold burn drift wake run fall rise stay ' +
  'the a my your our on in of to and still all like then when never always almost').split(' ');
const CHORDS = ['C', 'G', 'Am', 'F', 'Em', 'D', 'Dm', 'E7', 'Bm', 'A', 'Cmaj7', 'G7'] as const;
const KEYS = ['G major', 'C major', 'A minor', 'D major', 'E minor', 'F major'] as const;

function makeLine(r: Rng, id: string): LyricLine {
  const target = int(r, 25, 45);
  let text = '';
  const starts: number[] = [];
  while (text.length < 25 || text.length + 1 + 8 <= target) {
    const w = pick(r, WORDS);
    if (text.length >= 25 && text.length + 1 + w.length > target) break;
    starts.push(text ? text.length + 1 : 0);
    text += (text ? ' ' : '') + w;
  }
  const wanted = Math.min(int(r, 2, 3), starts.length);
  const chosen = starts.slice().sort(() => r() - 0.5).slice(0, wanted).sort((a, b) => a - b);
  const chords: ChordAnchor[] = chosen.map((offset, i) => ({ id: `${id}-c${i}`, symbol: pick(r, CHORDS), offset }));
  return { id, text, chords };
}

function makeSection(r: Rng, id: string, kind: Section['kind'], name: string): Section {
  return { id, kind, name, lines: Array.from({ length: 6 }, (_, i) => makeLine(r, `${id}-l${i}`)) };
}

export function makeSong(r: Rng, index: number): Song {
  const id = `song-${String(index).padStart(3, '0')}`;
  const sections: Song['sections'] = {};
  const add = (sid: string, kind: Section['kind'], name: string) => (sections[sid] = makeSection(r, `${id}-${sid}`, kind, name));
  // 8 arrangement slots; the chorus is one linked section, repeated 2 or 3 times.
  const order = r() < 0.5 ? ['v1', 'ch', 'v2', 'ch', 'br', 'ch', 'v3', 'v4'] : ['v1', 'ch', 'v2', 'ch', 'v3', 'br', 'v4', 'v5'];
  for (const sid of new Set(order)) {
    if (sid === 'ch') add(sid, 'chorus', 'Chorus');
    else if (sid === 'br') add(sid, 'bridge', 'Bridge');
    else add(sid, 'verse', `Verse ${sid.slice(1)}`);
  }
  return {
    id,
    title: `${pick(r, WORDS)} ${pick(r, WORDS)} ${pick(r, WORDS)}`.replace(/^./, (c) => c.toUpperCase()),
    sections: Object.fromEntries(Object.entries(sections).map(([k, s]) => [`${id}-${k}`, s])),
    arrangement: order.map((sid, i) => ({ id: `${id}-o${i}`, sectionId: `${id}-${sid}` })),
    key: pick(r, KEYS),
    bpm: int(r, 60, 150),
    updatedAt: BASE_AT + index * 1000,
    schemaVersion: 1,
  };
}

/** A small edit: reword one line. Used between versions and by the `save` benchmark. */
export function editSong(song: Song, step: number): Song {
  const copy = JSON.parse(JSON.stringify(song)) as Song;
  const section = Object.values(copy.sections)[step % Object.keys(copy.sections).length] as Section;
  const line = section.lines[step % section.lines.length] as LyricLine;
  line.text = line.text.slice(0, 20) + ` edit ${step}`;
  line.chords = line.chords.filter((c) => c.offset <= line.text.length);
  return copy;
}

/** Version ids sort by time (`v` + zero-padded `at`), so a folder listing is already in order. */
export const versionId = (at: number) => `v${String(at).padStart(14, '0')}`;

export function makeVersionAt(song: Song, at: number): Version {
  return makeVersion(song, `Edit at ${at}`, 'you', at, () => versionId(at));
}

export interface Library {
  songs: Song[];
  versions: Record<string, Version[]>; // oldest first
}

export function generateLibrary(): Library {
  const r = prng(20260101);
  const songs: Song[] = [];
  const versions: Record<string, Version[]> = {};
  for (let i = 0; i < SONG_COUNT; i++) {
    let song = makeSong(r, i);
    const count = i < HEAVY_SONGS ? HEAVY_VERSIONS : int(r, 0, 3);
    const list: Version[] = [];
    for (let v = 0; v < count; v++) {
      song = editSong(song, v);
      list.push(makeVersionAt(song, BASE_AT + 10_000_000 + i * 100_000 + v * 1000));
    }
    songs.push(song);
    versions[song.id] = list;
  }
  return { songs, versions };
}

export function describeData(lib: Library): string {
  const bytes = lib.songs.reduce((n, s) => n + JSON.stringify(s).length, 0) / lib.songs.length;
  const nVersions = Object.values(lib.versions).reduce((n, v) => n + v.length, 0);
  return `Data: ${lib.songs.length} songs, average song JSON ${Math.round(bytes)} bytes, ${nVersions} versions in total (${HEAVY_SONGS} songs hold ${HEAVY_VERSIONS}).`;
}
