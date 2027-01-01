/**
 * Reading what is on disk: parse, validate, repair and migrate a stored song,
 * tombstone or version. The local store hands any file's text to these and
 * gets back a clean object or a typed reason; it never validates anything.
 *
 * The song repair is ported from prototype/index.html `norm` and `cleanBpm`.
 * Functions are pure, never mutate their input and never throw.
 */
import { cleanSectionChart, cleanSongChart, cleanStart } from './chart';
import { cleanBpm } from './details';
import { cleanPlayers, isSafeBandId } from './bands';
import { newId } from './ids';
import { SCHEMA_VERSION } from './song';
import { SOUND_MAX } from './sound';
import type { ChordAnchor, ID, IdFactory, LyricLine, Section, SectionKind, Song, SongSnapshot, Version } from './types';
import { MAX_VERSION_MSG } from './versions';

/** A deleted song. Lives at songs/<id>.json in place of the song, so another device does not bring it back. */
export interface Tombstone {
  id: ID;
  deleted: true;
  updatedAt: number;
  schemaVersion: number;
}
export type StoredSong = Song | Tombstone;

export type ParseFailure =
  | { ok: false; kind: 'not-json'; reason: string } // JSON.parse threw (truncated or garbage)
  | { ok: false; kind: 'invalid'; reason: string } // JSON, but not repairable into the type
  | { ok: false; kind: 'newer'; schemaVersion: number }; // written by a newer app: leave the file alone
export type Parsed<T> = { ok: true; value: T; repaired: boolean } | ParseFailure;

type Obj = Record<string, unknown>;

const KINDS: readonly string[] = ['verse', 'chorus', 'bridge', 'intro', 'outro', 'custom'];

/** Upgrades a file written by schema version `from` (the key) to `from + 1`. */
export const MIGRATIONS: Record<number, (raw: Obj) => Obj> = {
  // Version 0 is prototype data (no schemaVersion). The repair fixes the rest.
  0: (raw) => ({ ...raw, schemaVersion: 1 }),
};

export function isTombstone(x: StoredSong): x is Tombstone {
  return (x as Tombstone).deleted === true;
}

export function makeTombstone(id: ID, now: number): Tombstone {
  return { id, deleted: true, updatedAt: now, schemaVersion: SCHEMA_VERSION };
}

const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const invalid = (reason: string): ParseFailure => ({ ok: false, kind: 'invalid', reason });

/** JSON with sorted keys, so two objects compare equal whatever their key order. */
function canonical(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) =>
    isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v,
  );
}

type Migrated = { ok: true; obj: Obj; migrated: boolean } | ParseFailure;

/** Checks schemaVersion (newer is refused, junk is invalid) and applies migrations in order. */
function migrate(raw: unknown): Migrated {
  if (!isObj(raw)) return invalid('not an object');
  let v = raw.schemaVersion === undefined ? 0 : raw.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return invalid('bad schemaVersion');
  if (v > SCHEMA_VERSION) return { ok: false, kind: 'newer', schemaVersion: v };
  let obj = raw;
  const migrated = v < SCHEMA_VERSION;
  for (; v < SCHEMA_VERSION; v++) obj = MIGRATIONS[v]!(obj);
  return { ok: true, obj, migrated };
}

function cleanChords(chords: unknown, text: string, makeId: IdFactory): ChordAnchor[] {
  if (!Array.isArray(chords)) return [];
  const seen = new Set<number>();
  const out: ChordAnchor[] = [];
  for (const c of chords) {
    if (!isObj(c)) continue;
    const offset = Math.max(0, Math.min(text.length, Math.round(+(c.offset as number) || 0)));
    if (seen.has(offset)) continue; // one chord per letter
    seen.add(offset);
    out.push({ id: String(c.id || makeId()), symbol: String(c.symbol || '?').slice(0, 12), offset });
  }
  return out;
}

function cleanLine(l: unknown, makeId: IdFactory): LyricLine {
  const o: Obj = isObj(l) ? l : {};
  const text = String(o.text || '');
  return { id: String(o.id || makeId()), text, chords: cleanChords(o.chords, text, makeId) };
}

/** Port of `norm`: the song content, without id and updatedAt. Null when it can't be a song. */
function cleanContent(x: Obj, makeId: IdFactory): SongSnapshot | null {
  const rawSections = x.sections;
  if (!isObj(rawSections) || !Array.isArray(x.arrangement)) return null;
  const sections: Record<ID, Section> = {};
  for (const k of Object.keys(rawSections)) {
    const s = rawSections[k];
    if (!isObj(s) || !Array.isArray(s.lines)) continue;
    const kind = KINDS.includes(s.kind as string) ? (s.kind as SectionKind) : 'verse';
    sections[k] = { id: k, kind, name: String(s.name || 'Section'), lines: s.lines.map((l) => cleanLine(l, makeId)), ...cleanSectionChart(s) };
  }
  const arrangement = x.arrangement
    .filter((o): o is Obj => isObj(o) && typeof o.sectionId === 'string' && Object.hasOwn(sections, o.sectionId))
    .map((o) => {
      const startsAt = cleanStart(o.startsAt);
      return { id: String(o.id || makeId()), sectionId: o.sectionId as ID, ...(startsAt === undefined ? {} : { startsAt }) };
    });
  const out: SongSnapshot = {
    title: String(x.title || ''),
    sections,
    arrangement,
    // Any string is kept: a key the picker doesn't list is shown as-is, never dropped (parseKey returns null for it).
    key: typeof x.key === 'string' ? x.key : '',
    bpm: cleanBpm(x.bpm),
    ...cleanSongChart(x),
    schemaVersion: SCHEMA_VERSION,
  };
  if (x.sound !== undefined) out.sound = String(x.sound || '').slice(0, SOUND_MAX);
  if (x.instrumental !== undefined) out.instrumental = !!x.instrumental;
  // `players` replaces `instruments` (epic #211): an old file's instrument rows become players with only an instrument.
  if (Array.isArray(x.players)) out.players = cleanPlayers(x.players);
  else if (Array.isArray(x.instruments)) out.players = cleanPlayers(x.instruments.filter((i) => typeof i === 'string'));
  if (isSafeBandId(x.bandId)) out.bandId = x.bandId;
  if (typeof x.profileId === 'string' && x.profileId) out.profileId = x.profileId.slice(0, 40);
  else if (x.profileId === null) out.profileId = null;
  return out;
}

function validateTombstone(obj: Obj, expectedId: ID | undefined, migrated: boolean): Parsed<Tombstone> {
  const id = expectedId ?? obj.id;
  if (typeof id !== 'string' || !id) return invalid('tombstone has no id');
  const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0;
  const value = makeTombstone(id, updatedAt);
  return { ok: true, value, repaired: migrated || canonical(value) !== canonical(obj) };
}

export function validateStoredSong(raw: unknown, expectedId?: ID, makeId: IdFactory = newId): Parsed<StoredSong> {
  const m = migrate(raw);
  if (!m.ok) return m;
  if (m.obj.deleted === true) return validateTombstone(m.obj, expectedId, m.migrated);
  const id = expectedId ?? m.obj.id;
  if (typeof id !== 'string' || !id) return invalid('song has no id');
  const content = cleanContent(m.obj, makeId);
  if (!content) return invalid('song has no sections or arrangement');
  const value: Song = { ...content, id, updatedAt: +(m.obj.updatedAt as number) || 0 };
  return { ok: true, value, repaired: m.migrated || canonical(value) !== canonical(m.obj) };
}

function parseJson(text: string): { ok: true; raw: unknown } | ParseFailure {
  try {
    return { ok: true, raw: JSON.parse(text) as unknown };
  } catch (e) {
    return { ok: false, kind: 'not-json', reason: e instanceof Error ? e.message : 'not JSON' };
  }
}

/** Parses songs/<id>.json. `expectedId` is the file name's id; it wins over the id inside the file (repair). */
export function parseStoredSong(text: string, expectedId?: ID, makeId: IdFactory = newId): Parsed<StoredSong> {
  const j = parseJson(text);
  return j.ok ? validateStoredSong(j.raw, expectedId, makeId) : j;
}

export function validateVersion(raw: unknown, expectedId?: ID, makeId: IdFactory = newId): Parsed<Version> {
  if (!isObj(raw)) return invalid('not an object');
  const id = expectedId ?? raw.id;
  if (typeof id !== 'string' || !id) return invalid('version has no id');
  if (typeof raw.at !== 'number' || !Number.isFinite(raw.at)) return invalid('version has no time');
  // The snapshot's own schemaVersion drives migration, and "newer" wins over anything else.
  const m = migrate(raw.snapshot);
  if (!m.ok) return m;
  const content = cleanContent(m.obj, makeId);
  if (!content) return invalid('snapshot is not a song');
  const msg = (typeof raw.msg === 'string' ? raw.msg : '').trim().slice(0, MAX_VERSION_MSG).trim();
  const value: Version = { id, at: raw.at, by: raw.by === 'device' ? 'device' : 'you', msg: msg || 'Saved version', snapshot: content };
  return { ok: true, value, repaired: m.migrated || canonical(value) !== canonical({ ...raw, snapshot: m.obj }) };
}

/** Parses versions/<songId>/<versionId>.json. `expectedId` as above. */
export function parseVersion(text: string, expectedId?: ID, makeId: IdFactory = newId): Parsed<Version> {
  const j = parseJson(text);
  return j.ok ? validateVersion(j.raw, expectedId, makeId) : j;
}

/** Rebuilds a song from a version (used when a song file is lost). */
export function songFromVersion(songId: ID, version: Version): Song {
  const snapshot = JSON.parse(JSON.stringify(version.snapshot)) as SongSnapshot;
  return { ...snapshot, id: songId, updatedAt: version.at, schemaVersion: SCHEMA_VERSION };
}
