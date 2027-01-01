import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../song';
import {
  isTombstone,
  makeTombstone,
  parseStoredSong,
  parseVersion,
  songFromVersion,
  validateStoredSong,
  validateVersion,
  type StoredSong,
} from '../stored';
import { contentSignature, makeVersion, snapshotOf } from '../versions';
import type { Song } from '../types';
import { counter, paperPlanets } from './fixtures';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;
const json = (x: unknown) => JSON.stringify(x);
const song = (r: ReturnType<typeof parseStoredSong>) => {
  if (!r.ok) throw new Error('expected ok: ' + JSON.stringify(r));
  return r.value as Song;
};

/** A song as the prototype stored it. */
const prototypeSong = () => ({
  title: 'Old',
  sections: {
    a: {
      kind: 'verse',
      name: 'Verse 1',
      lines: [{ text: 'hello', chords: [{ symbol: 'G', offset: 99 }, { id: 'c2', symbol: 'C', offset: -4 }] }],
    },
  },
  arrangement: [{ id: 'o1', sectionId: 'a' }],
  updatedAt: 5,
  sound: '',
  key: '',
  bpm: '',
  instrumental: false,
  profileId: '',
});

describe('parseStoredSong', () => {
  it('round-trips a valid song', () => {
    const s = paperPlanets();
    const r = parseStoredSong(json(s), s.id);
    expect(r).toEqual({ ok: true, value: s, repaired: false });
  });

  it('reports truncated and empty text as not-json', () => {
    expect(parseStoredSong(json(paperPlanets()).slice(0, 50))).toMatchObject({ ok: false, kind: 'not-json' });
    expect(parseStoredSong('')).toMatchObject({ ok: false, kind: 'not-json' });
  });

  it('rejects things that cannot be a song', () => {
    for (const bad of ['null', '[]', '42']) expect(parseStoredSong(bad, 'x')).toMatchObject({ ok: false, kind: 'invalid' });
    const noSections: Record<string, unknown> = { ...paperPlanets() };
    delete noSections.sections;
    expect(parseStoredSong(json(noSections))).toMatchObject({ ok: false, kind: 'invalid' });
    expect(parseStoredSong(json({ ...paperPlanets(), arrangement: {} }))).toMatchObject({ ok: false, kind: 'invalid' });
    expect(parseStoredSong(json({ ...prototypeSong() }))).toMatchObject({ ok: false, kind: 'invalid' }); // no id, none expected
    expect(parseStoredSong(json({ ...paperPlanets(), schemaVersion: -1 }))).toMatchObject({ ok: false, kind: 'invalid' });
    expect(parseStoredSong(json({ ...paperPlanets(), schemaVersion: 1.5 }))).toMatchObject({ ok: false, kind: 'invalid' });
  });

  it('migrates and repairs prototype data', () => {
    const r = parseStoredSong(json(prototypeSong()), 'old', counter('n'));
    expect(r).toMatchObject({ ok: true, repaired: true });
    const s = song(r);
    expect(s.id).toBe('old');
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(s.bpm).toBeNull();
    expect(s.sound).toBe('');
    expect(s.instrumental).toBe(false);
    expect(s.profileId).toBeUndefined();
    const chords = s.sections.a!.lines[0]!.chords;
    expect(chords.map((c) => c.offset).sort()).toEqual([0, 5]);
    expect(chords.every((c) => c.id)).toBe(true);
    expect(s.sections.a!.lines[0]!.id).toBeTruthy();
  });

  it('refuses a newer schemaVersion', () => {
    expect(parseStoredSong(json({ ...paperPlanets(), schemaVersion: 2 }))).toEqual({ ok: false, kind: 'newer', schemaVersion: 2 });
    expect(parseStoredSong(json({ id: 'a', deleted: true, updatedAt: 1, schemaVersion: 2 }))).toMatchObject({ kind: 'newer' });
  });

  it('lets the file name win over the id inside', () => {
    const r = parseStoredSong(json(paperPlanets()), 'other');
    expect(song(r).id).toBe('other');
    expect(r).toMatchObject({ repaired: true });
  });

  it('drops dangling arrangement entries, fixes kinds, keeps one chord per offset', () => {
    const raw = paperPlanets() as unknown as Raw;
    raw.arrangement.push({ id: 'zz', sectionId: 'gone' });
    raw.sections.v1.kind = 'refrain';
    raw.sections.v1.lines[0].chords.push({ id: 'dup', symbol: 'F', offset: 0 });
    const s = song(parseStoredSong(json(raw), 'demo'));
    expect(s.arrangement.map((o) => o.id)).toEqual(['o1', 'o2', 'o3', 'o4']);
    expect(s.sections.v1!.kind).toBe('verse');
    const atZero = s.sections.v1!.lines[0]!.chords.filter((c) => c.offset === 0);
    expect(atZero.map((c) => c.symbol)).toEqual(['G']);
  });

  it('clamps bad bpm to null and truncates long symbols', () => {
    const raw = { ...paperPlanets(), bpm: 500 } as unknown as Raw;
    raw.sections.v1.lines[0].chords[0].symbol = 'x'.repeat(20);
    const s = song(parseStoredSong(json(raw), 'demo'));
    expect(s.bpm).toBeNull();
    expect(s.sections.v1!.lines[0]!.chords[0]!.symbol).toHaveLength(12);
  });
});

describe('players on load (R2, R8)', () => {
  it('moves an old instrument list to players: strings only, cut to the limits', () => {
    const raw = { ...paperPlanets(), instruments: ['bass', 7, 'x'.repeat(200), ...Array.from({ length: 10 }, () => 'drums')] };
    const r = parseStoredSong(JSON.stringify(raw), raw.id);
    expect(r.ok).toBe(true);
    const s = (r as { value: StoredSong }).value as Song;
    expect(s.players).toHaveLength(8);
    expect(s.players![0]).toEqual({ instrument: 'bass' });
    expect(s.players![1]!.instrument).toHaveLength(80);
    expect(s).not.toHaveProperty('instruments');
    expect((r as { repaired: boolean }).repaired).toBe(true);
  });

  it('keeps players, drops bad players and bad fields, and keeps the song', () => {
    const raw = {
      ...paperPlanets(),
      players: [{ instrument: 'bass', qualities: 'round', name: 'Sam' }, null, 7, { instrument: 3, qualities: 'warm' }, { name: { x: 1 }, instrument: 'drums', qualities: ['no'] }],
      bandId: 'band_1',
    };
    const r = parseStoredSong(JSON.stringify(raw), raw.id);
    expect(r.ok).toBe(true);
    const s = (r as { value: StoredSong }).value as Song;
    expect(s.players).toEqual([{ instrument: 'bass', qualities: 'round', name: 'Sam' }, { instrument: '', qualities: 'warm' }, { instrument: 'drums' }]);
    expect(s.bandId).toBe('band_1');
  });

  it('drops a band id that is not safe', () => {
    for (const bandId of [7, '', '../x', 'a b']) {
      const raw = { ...paperPlanets(), bandId };
      const s = (parseStoredSong(JSON.stringify(raw), raw.id) as { value: Song }).value;
      expect(s).not.toHaveProperty('bandId');
    }
  });

  it('loads an older song with no instruments', () => {
    const r = parseStoredSong(JSON.stringify(paperPlanets()), paperPlanets().id);
    expect((r as { value: Song }).value.players).toBeUndefined();
  });
});

describe('key on load', () => {
  it('keeps any key string, listed or not, and drops a non-string', () => {
    expect(song(parseStoredSong(json({ ...paperPlanets(), key: 'G major' }), 'demo')).key).toBe('G major');
    expect(song(parseStoredSong(json({ ...paperPlanets(), key: 'G' }), 'demo')).key).toBe('G');
    expect(song(parseStoredSong(json({ ...paperPlanets(), key: 7 }), 'demo')).key).toBe('');
  });
});

describe('tombstones', () => {
  it('make, detect and round-trip', () => {
    const t = makeTombstone('abc', 9);
    expect(t).toEqual({ id: 'abc', deleted: true, updatedAt: 9, schemaVersion: SCHEMA_VERSION });
    expect(isTombstone(t)).toBe(true);
    expect(isTombstone(paperPlanets() as StoredSong)).toBe(false);
    expect(parseStoredSong(json(t), 'abc')).toEqual({ ok: true, value: t, repaired: false });
  });

  it('repairs a junk updatedAt to 0', () => {
    const r = parseStoredSong(json({ id: 'abc', deleted: true, updatedAt: 'soon', schemaVersion: 1, extra: 1 }), 'abc');
    expect(r).toEqual({ ok: true, value: makeTombstone('abc', 0), repaired: true });
  });

  it('needs an id', () => {
    expect(validateStoredSong({ deleted: true, updatedAt: 1, schemaVersion: 1 })).toMatchObject({ ok: false, kind: 'invalid' });
  });
});

describe('versions', () => {
  const version = () => makeVersion(paperPlanets(), 'Chorus pass', 'you', 1000, counter('v'));

  it('round-trips a valid version', () => {
    const v = version();
    expect(parseVersion(json(v), v.id)).toEqual({ ok: true, value: v, repaired: false });
  });

  it('rejects a bad time or a bad snapshot', () => {
    expect(validateVersion({ ...version(), at: 'noon' })).toMatchObject({ ok: false, kind: 'invalid' });
    expect(validateVersion({ ...version(), snapshot: { title: 'x' } })).toMatchObject({ ok: false, kind: 'invalid' });
    expect(validateVersion({ ...version(), snapshot: null })).toMatchObject({ ok: false, kind: 'invalid' });
    expect(parseVersion('{"id":')).toMatchObject({ ok: false, kind: 'not-json' });
  });

  it('refuses a newer snapshot', () => {
    const v = version();
    expect(validateVersion({ ...v, snapshot: { ...v.snapshot, schemaVersion: 2 } })).toEqual({ ok: false, kind: 'newer', schemaVersion: 2 });
  });

  it('fills an empty message and a bad author', () => {
    const r = validateVersion({ ...version(), msg: '   ', by: 'robot' });
    expect(r).toMatchObject({ ok: true, repaired: true });
    if (r.ok) expect(r.value).toMatchObject({ msg: 'Saved version', by: 'you' });
  });

  it('lets the file name win over the id inside', () => {
    const r = validateVersion(version(), 'other');
    expect(r).toMatchObject({ ok: true, repaired: true });
    if (r.ok) expect(r.value.id).toBe('other');
  });
});

describe('songFromVersion', () => {
  it('rebuilds a song with the version content', () => {
    const v = makeVersion(paperPlanets(), 'x', 'you', 1234, counter('v'));
    const s = songFromVersion('lost', v);
    expect(s.id).toBe('lost');
    expect(s.updatedAt).toBe(1234);
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(contentSignature(snapshotOf(s))).toBe(contentSignature(v.snapshot));
  });
});

describe('purity', () => {
  it('does not mutate its input', () => {
    const raw = prototypeSong();
    const copy = json(raw);
    validateStoredSong(raw, 'old', counter('n'));
    expect(json(raw)).toBe(copy);
    const v = { ...makeVersion(paperPlanets(), '  ', 'device', 1), msg: ' ' };
    const vcopy = json(v);
    validateVersion(v);
    expect(json(v)).toBe(vcopy);
  });
});
