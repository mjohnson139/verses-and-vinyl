/**
 * Albums (epic #136, docs/plans/2026-12-12-albums-and-app-helper.md): a named,
 * ordered list of songs. A song can be on many albums; a track list holds each
 * song once. Album functions never touch a song, so no album change can delete one.
 * Edits return a new album (or the same one when nothing changes) and never stamp
 * updatedAt: the caller does, as with songs.
 */
import { newId } from './ids';
import type { ID, IdFactory } from './types';

export const ALBUM_SCHEMA_VERSION = 1;
export const ALBUM_NAME_MAX = 80;
/** The app's four cover colours (app/src/library/library.ts `COVERS`), by name. */
export const ALBUM_COLORS = ['pink', 'violet', 'gold', 'green'] as const;
export type AlbumColor = (typeof ALBUM_COLORS)[number];

export interface Album {
  id: ID;
  name: string;
  color: AlbumColor;
  /** Song ids in play order, no repeats. A deleted song's id stays until the track is removed. */
  trackIds: ID[];
  updatedAt: number;
  schemaVersion: number;
}

export function isAlbumColor(v: unknown): v is AlbumColor {
  return typeof v === 'string' && (ALBUM_COLORS as readonly string[]).includes(v);
}

/**
 * Trims, joins runs of white space and cuts to 80 code points; '' when nothing is left.
 * The cut never splits a surrogate pair; it can split a joined emoji at the 80th place, which is accepted.
 */
export function cleanAlbumName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return Array.from(raw.replace(/\s+/g, ' ').trim()).slice(0, ALBUM_NAME_MAX).join('').trim();
}

/** The colour used least by the albums there are, first in ALBUM_COLORS on a tie. */
export function nextAlbumColor(albums: readonly Pick<Album, 'color'>[]): AlbumColor {
  const counts = ALBUM_COLORS.map((c) => albums.filter((a) => a.color === c).length);
  return ALBUM_COLORS[counts.indexOf(Math.min(...counts))]!;
}

/** A new, empty album, or null when the name is empty after cleaning. */
export function createAlbum(name: string, now: number, opts: { color?: AlbumColor; trackIds?: readonly ID[]; makeId?: IdFactory } = {}): Album | null {
  const clean = cleanAlbumName(name);
  if (!clean) return null;
  return {
    id: (opts.makeId ?? newId)(),
    name: clean,
    color: isAlbumColor(opts.color) ? opts.color : 'pink',
    trackIds: uniqueIds(opts.trackIds ?? []),
    updatedAt: now,
    schemaVersion: ALBUM_SCHEMA_VERSION,
  };
}

/** An empty or unchanged name keeps the album as it is. */
export function renameAlbum(album: Album, name: string): Album {
  const clean = cleanAlbumName(name);
  return !clean || clean === album.name ? album : { ...album, name: clean };
}

export function setAlbumColor(album: Album, color: AlbumColor): Album {
  return !isAlbumColor(color) || color === album.color ? album : { ...album, color };
}

/** Adds the song at the end, or at `at` (clamped). A song already on the album stays where it is. */
export function addToAlbum(album: Album, songId: ID, at?: number): Album {
  if (!songId || album.trackIds.includes(songId)) return album;
  const ids = [...album.trackIds];
  const i = at === undefined || !Number.isFinite(at) ? ids.length : clamp(Math.trunc(at), 0, ids.length);
  ids.splice(i, 0, songId);
  return { ...album, trackIds: ids };
}

/** Adds each song not on the album yet, at the end, in the order given. */
export function addAllToAlbum(album: Album, songIds: readonly ID[]): Album {
  return songIds.reduce((a, id) => addToAlbum(a, id), album);
}

export function removeFromAlbum(album: Album, songId: ID): Album {
  return album.trackIds.includes(songId) ? { ...album, trackIds: album.trackIds.filter((id) => id !== songId) } : album;
}

/** Moves the track at `from` to `to` (both clamped). Out of range or no move: the same album. */
export function moveTrack(album: Album, from: number, to: number): Album {
  const n = album.trackIds.length;
  if (!Number.isInteger(from) || from < 0 || from >= n || !Number.isFinite(to)) return album;
  const dest = clamp(Math.trunc(to), 0, n - 1);
  if (dest === from) return album;
  const ids = [...album.trackIds];
  const [id] = ids.splice(from, 1);
  ids.splice(dest, 0, id!);
  return { ...album, trackIds: ids };
}

/** Removes one album from a list. The songs on it are not touched. */
export function deleteAlbum(albums: readonly Album[], albumId: ID): Album[] {
  return albums.filter((a) => a.id !== albumId);
}

/** The album's tracks that exist in `songs`, in track order. A missing (deleted) song is skipped. */
export function albumTracks<S extends { id: ID }>(album: Pick<Album, 'trackIds'>, songs: readonly S[]): S[] {
  const byId = new Map(songs.map((s) => [s.id, s] as const));
  return album.trackIds.flatMap((id) => {
    const s = byId.get(id);
    return s ? [s] : [];
  });
}

/** The albums that hold the song, in list order. */
export function albumsWithSong<A extends Pick<Album, 'trackIds'>>(albums: readonly A[], songId: ID): A[] {
  return albums.filter((a) => a.trackIds.includes(songId));
}

/** Albums sorted by name (case and accents ignored), then id, for the album row. */
export function sortAlbums<A extends Pick<Album, 'id' | 'name'>>(albums: readonly A[]): A[] {
  return [...albums].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** An id that is safe as a file name: letters, digits, '_' and '-', 1 to 64 characters. Ids from `newId` always pass. */
export function isSafeAlbumId(id: unknown): id is ID {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

/** True for an album file from a newer app. The store keeps such a file as it is and never writes over it. */
export function isNewerAlbum(raw: unknown): boolean {
  const v = raw as { schemaVersion?: unknown } | null;
  return !!v && typeof v === 'object' && typeof v.schemaVersion === 'number' && v.schemaVersion > ALBUM_SCHEMA_VERSION;
}

/** What a deleted album leaves in its file, so a later sync does not bring it back (as a song tombstone). */
export interface AlbumTombstone {
  id: ID;
  deleted: true;
  updatedAt: number;
  schemaVersion: number;
}

export function makeAlbumTombstone(id: ID, now: number): AlbumTombstone {
  return { id, deleted: true, updatedAt: now, schemaVersion: ALBUM_SCHEMA_VERSION };
}

export function isAlbumTombstone(raw: unknown): boolean {
  const v = raw as { deleted?: unknown; id?: unknown } | null;
  return !!v && typeof v === 'object' && v.deleted === true && typeof v.id === 'string';
}

/** True for a plain object with a `trackIds` list and no `sections`: an album file, not a song file. */
export function isAlbumFile(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const v = raw as Record<string, unknown>;
  return Array.isArray(v.trackIds) && !('sections' in v);
}

/**
 * An album from a file, healed: a bad name becomes "Untitled album", a bad colour
 * "pink", bad or repeated track ids are dropped, a bad time 0. Null when there is
 * no safe id (`isSafeAlbumId`), for a tombstone, the file is a tombstone, or the file is from a newer app: tell the two apart with `isNewerAlbum`.
 */
export function readAlbum(raw: unknown): Album | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  if (!isSafeAlbumId(v.id) || isAlbumTombstone(v)) return null;
  if (typeof v.schemaVersion === 'number' && v.schemaVersion > ALBUM_SCHEMA_VERSION) return null;
  const tracks = Array.isArray(v.trackIds) ? v.trackIds.filter((t): t is string => typeof t === 'string' && t.length > 0) : [];
  return {
    id: v.id,
    name: cleanAlbumName(v.name) || 'Untitled album',
    color: isAlbumColor(v.color) ? v.color : 'pink',
    trackIds: uniqueIds(tracks),
    updatedAt: typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) ? v.updatedAt : 0,
    schemaVersion: ALBUM_SCHEMA_VERSION,
  };
}

function uniqueIds(ids: readonly ID[]): ID[] {
  return [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))];
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
