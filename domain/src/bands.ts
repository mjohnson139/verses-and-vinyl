/**
 * Bands (epic #211, docs/plans/2026-12-18-bands.md). A band is a named group of players, saved one time
 * and used by many songs (owner, 2026-12-18: "a collection of people with their various instruments and
 * the qualities, and then they come together to make a song"). A song uses a band by id (`Song.bandId`),
 * or its own players (`Song.players`) when it has no band.
 *
 * A player's name is a label for the songwriter. It never goes into a prompt (`playerPrompt`).
 * Functions are pure, never mutate their input and never stamp `updatedAt` on an edit (the caller does).
 */
import { newId } from './ids';
import { cutText } from './song';
import type { ID, IdFactory, Player, Song } from './types';

export const BAND_SCHEMA_VERSION = 1;
/** The most players a band, or a song's own players, can hold. */
export const PLAYERS_MAX = 8;
/** The most characters an instrument prompt can hold. */
export const INSTRUMENT_MAX = 80;
/** The most characters the qualities of a player can hold. */
export const QUALITIES_MAX = 80;
/** The most characters a player name can hold. */
export const PLAYER_NAME_MAX = 40;
/** The most characters a band name can hold. */
export const BAND_NAME_MAX = 40;

export interface Band {
  id: ID;
  name: string;
  players: Player[];
  createdAt: number;
  /** Stamped by the caller, never by an edit function. */
  updatedAt: number;
  schemaVersion: number;
}

/** What a deleted band leaves in its file, so a later sync does not bring it back. */
export interface BandTombstone {
  id: ID;
  deleted: true;
  updatedAt: number;
  schemaVersion: number;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const oneLine = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * One player as stored. Keeps spaces and empty text, because the songwriter may be typing. Each field is
 * cut to its limit. A field that is not a string is dropped. Null when the value is not an object.
 */
export function cleanPlayer(raw: unknown): Player | null {
  if (typeof raw === 'string') return { instrument: cutText(raw, INSTRUMENT_MAX) }; // an old instrument row
  if (!isObj(raw)) return null;
  const out: Player = { instrument: typeof raw.instrument === 'string' ? cutText(raw.instrument, INSTRUMENT_MAX) : '' };
  if (typeof raw.name === 'string' && raw.name) out.name = cutText(raw.name, PLAYER_NAME_MAX);
  if (typeof raw.qualities === 'string' && raw.qualities) out.qualities = cutText(raw.qualities, QUALITIES_MAX);
  return out;
}

/**
 * The player list as stored: at most PLAYERS_MAX players, each cleaned. A string is an old instrument row
 * and becomes a player with only an instrument. Values that are not players are dropped.
 */
export function cleanPlayers(list: readonly unknown[]): Player[] {
  return list.flatMap((x) => {
    const p = cleanPlayer(x);
    return p ? [p] : [];
  }).slice(0, PLAYERS_MAX);
}

function samePlayers(a: readonly Player[], b: readonly Player[]): boolean {
  return a.length === b.length && a.every((p, i) => {
    const q = b[i]!;
    return p.instrument === q.instrument && (p.name ?? '') === (q.name ?? '') && (p.qualities ?? '') === (q.qualities ?? '');
  });
}

/**
 * A song's own players, edited. Same object when nothing changes. An empty list removes the field.
 * Never stamps updatedAt (the caller does).
 */
export function setPlayers<S extends Pick<Song, 'players'>>(song: S, list: readonly unknown[]): S {
  const next = cleanPlayers(list);
  if (samePlayers(next, song.players ?? [])) return song;
  if (!next.length) {
    const rest = { ...song };
    delete rest.players;
    return rest;
  }
  return { ...song, players: next };
}

/** True when the songwriter typed something in any field of the player. */
export const hasPlayerText = (p: Player): boolean => [p.instrument, p.qualities, p.name].some((x) => !!x?.trim());

/** The saved band a song uses, or none (null or ''). Same object when nothing changes. */
export function setBand<S extends Pick<Song, 'bandId'>>(song: S, bandId: ID | null): S {
  if ((song.bandId ?? '') === (bandId ?? '')) return song;
  if (!bandId) {
    const rest = { ...song };
    delete rest.bandId;
    return rest;
  }
  return { ...song, bandId };
}

/**
 * The text one player gives a prompt: the instrument, then the qualities in brackets. Never the name.
 * '' when the player has no instrument.
 */
export function playerPrompt(p: Pick<Player, 'instrument' | 'qualities'>): string {
  const instrument = oneLine(p.instrument ?? '');
  if (!instrument) return '';
  const qualities = oneLine(p.qualities ?? '');
  return qualities ? `${instrument} (${qualities})` : instrument;
}

/** The players a song plays with: its band's players, else its own. Prompts call this through `songWithBand`. */
export function songPlayers(song: Pick<Song, 'bandId' | 'players'>, bands: readonly Pick<Band, 'id' | 'players'>[]): Player[] {
  const band = song.bandId ? bands.find((b) => b.id === song.bandId) : undefined;
  return band ? band.players : (song.players ?? []);
}

/**
 * The song with its band's players in `players`, so the prompt functions in `sound.ts` (which take only a
 * song) use the band. The same song when it has no band, or its band is missing; then its own players stand.
 * Use this for prompts only: never save the result, or the song would keep a copy of the band.
 */
export function songWithBand<S extends Pick<Song, 'bandId' | 'players'>>(song: S, bands: readonly Pick<Band, 'id' | 'players'>[]): S {
  const band = song.bandId ? bands.find((b) => b.id === song.bandId) : undefined;
  return band ? { ...song, players: band.players } : song;
}

/** A band name: one line, trimmed, at most BAND_NAME_MAX characters. '' when it is not a string. */
export function cleanBandName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return Array.from(oneLine(raw)).slice(0, BAND_NAME_MAX).join('').trim();
}

/** A new band, or null when the name is empty after cleaning. */
export function createBand(name: string, now: number, opts: { players?: readonly unknown[]; makeId?: IdFactory } = {}): Band | null {
  const clean = cleanBandName(name);
  if (!clean) return null;
  return {
    id: (opts.makeId ?? newId)(),
    name: clean,
    players: cleanPlayers(opts.players ?? []),
    createdAt: now,
    updatedAt: now,
    schemaVersion: BAND_SCHEMA_VERSION,
  };
}

/** An empty or unchanged name keeps the band as it is. */
export function renameBand(band: Band, name: string): Band {
  const clean = cleanBandName(name);
  return !clean || clean === band.name ? band : { ...band, name: clean };
}

/** The band's players, edited. Same band when nothing changes. */
export function setBandPlayers(band: Band, list: readonly unknown[]): Band {
  const next = cleanPlayers(list);
  return samePlayers(next, band.players) ? band : { ...band, players: next };
}

/** The songs that use the band, in list order. */
export function songsUsingBand<S extends Pick<Song, 'bandId'>>(songs: readonly S[], bandId: ID): S[] {
  return songs.filter((s) => s.bandId === bandId);
}

/**
 * Deletes a band and keeps the sound of each song that used it: each such song gets a copy of the band's
 * players as its own players, and its band link is cleared. Returns the new lists and the ids of the songs
 * that changed, so the store writes those songs before the band tombstone. Does not stamp updatedAt.
 */
export function deleteBand<S extends Pick<Song, 'id' | 'bandId' | 'players'>>(
  songs: readonly S[],
  bands: readonly Band[],
  bandId: ID,
): { songs: S[]; bands: Band[]; changedSongIds: ID[] } {
  const band = bands.find((b) => b.id === bandId);
  if (!band) return { songs: [...songs], bands: [...bands], changedSongIds: [] };
  const changed: ID[] = [];
  const next = songs.map((s) => {
    if (s.bandId !== bandId) return s;
    changed.push(s.id);
    return setBand(setPlayers(s, band.players), null);
  });
  return { songs: next, bands: bands.filter((b) => b.id !== bandId), changedSongIds: changed };
}

/** Bands sorted by name (case and accents ignored), then id. */
export function sortBands<B extends Pick<Band, 'id' | 'name'>>(bands: readonly B[]): B[] {
  return [...bands].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** True for a plain object with a `players` list and no `sections` or `trackIds`: a band file, not a song or album file. */
export function isBandFile(raw: unknown): boolean {
  return isObj(raw) && Array.isArray(raw.players) && !('sections' in raw) && !('trackIds' in raw);
}

/** An id that is safe as a file name: letters, digits, '_' and '-', 1 to 64 characters. */
export function isSafeBandId(id: unknown): id is ID {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export function makeBandTombstone(id: ID, now: number): BandTombstone {
  return { id, deleted: true, updatedAt: now, schemaVersion: BAND_SCHEMA_VERSION };
}

export function isBandTombstone(raw: unknown): boolean {
  return isObj(raw) && raw.deleted === true && typeof raw.id === 'string';
}

/** True for a band file from a newer app. The store keeps such a file as it is and never writes over it. */
export function isNewerBand(raw: unknown): boolean {
  return isObj(raw) && typeof raw.schemaVersion === 'number' && raw.schemaVersion > BAND_SCHEMA_VERSION;
}

/**
 * A band from a file, healed: a bad name becomes "Untitled band", bad players and bad player fields are
 * dropped, a bad time is 0. Null when there is no safe id, for a tombstone, or for a file from a newer app.
 */
export function readBand(raw: unknown): Band | null {
  if (!isObj(raw) || !isSafeBandId(raw.id) || isBandTombstone(raw) || isNewerBand(raw)) return null;
  const time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  const updatedAt = time(raw.updatedAt);
  return {
    id: raw.id,
    name: cleanBandName(raw.name) || 'Untitled band',
    players: Array.isArray(raw.players) ? cleanPlayers(raw.players) : [],
    createdAt: raw.createdAt === undefined ? updatedAt : time(raw.createdAt),
    updatedAt,
    schemaVersion: BAND_SCHEMA_VERSION,
  };
}
