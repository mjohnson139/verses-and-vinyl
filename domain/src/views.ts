/**
 * The fixed views of My Songs (epic #136): Singles, Recent, New and All.
 * Pure: the clock is passed in. Entries are the library index rows.
 */
import type { Album } from './albums';
import type { ID } from './types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const RECENT_DAYS = 14;
export const NEW_DAYS = 14;

export type SongView = 'singles' | 'recent' | 'new' | 'all';
export const SONG_VIEWS: readonly SongView[] = ['singles', 'recent', 'new', 'all'];

export interface ViewEntry {
  id: ID;
  updatedAt: number;
  /** When the song was made. Older index rows have none: an older song from before this feature, which is never in New. */
  createdAt?: number;
}

const madeAt = (e: ViewEntry) => (typeof e.createdAt === 'number' && Number.isFinite(e.createdAt) ? e.createdAt : -Infinity);
const byTime = (time: (e: ViewEntry) => number) => (a: ViewEntry, b: ViewEntry) => time(b) - time(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Every song, newest edit first. */
export function allSongs<E extends ViewEntry>(entries: readonly E[]): E[] {
  return [...entries].sort(byTime((e) => e.updatedAt));
}

/** Songs edited in the last 14 days (a time from a clock ahead of this one counts), newest edit first. */
export function recentSongs<E extends ViewEntry>(entries: readonly E[], now: number): E[] {
  const from = now - RECENT_DAYS * DAY_MS;
  return allSongs(entries.filter((e) => e.updatedAt >= from));
}

/** Songs made in the last 14 days, newest first. A row with no createdAt is an older song and is left out. */
export function newSongs<E extends ViewEntry>(entries: readonly E[], now: number): E[] {
  const from = now - NEW_DAYS * DAY_MS;
  return [...entries].filter((e) => madeAt(e) >= from).sort(byTime(madeAt));
}

/** Songs on no album (an id in no album's trackIds), newest edit first. With no albums this is every song. */
export function singleSongs<E extends ViewEntry>(entries: readonly E[], albums: readonly Pick<Album, 'trackIds'>[]): E[] {
  const onAlbum = new Set(albums.flatMap((a) => a.trackIds));
  return allSongs(entries.filter((e) => !onAlbum.has(e.id)));
}

export function songsInView<E extends ViewEntry>(view: SongView, entries: readonly E[], now: number, albums: readonly Pick<Album, 'trackIds'>[] = []): E[] {
  if (view === 'singles') return singleSongs(entries, albums);
  return view === 'recent' ? recentSongs(entries, now) : view === 'new' ? newSongs(entries, now) : allSongs(entries);
}
