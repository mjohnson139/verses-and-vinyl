/**
 * The library's rules, kept out of the screens: the list it shows, what
 * happens to a song when the songwriter leaves it, and the words under the
 * heading. Ported from the prototype's `goLibrary`, `deleteSong`,
 * `undoDelete`, `ago` and `libSub`.
 */
import { ALBUM_COLORS, displayTitle, isBlankSong, summaryText } from '@verses-and-vinyl/domain';
import type { Album, AlbumColor, ID, Song } from '@verses-and-vinyl/domain';
import { songEntry } from '../store/core';
import type { SongEntry } from '../store';
import type { SaveStatus } from './autosave';

const newestFirst = (a: SongEntry, b: SongEntry) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1);

/**
 * The song's row as the library shows it, newest edit first. A row keeps the time the song was
 * made, which the song file does not hold (an older song has none, and
 * stays without one). A song with no row yet is new: its row takes `createdAt`.
 */
export function upsertEntry(list: SongEntry[], song: Song, createdAt?: number): SongEntry[] {
  const row = list.find((e) => e.id === song.id);
  const made = row ? row.createdAt : createdAt;
  return [...list.filter((e) => e.id !== song.id), songEntry(song, made)].sort(newestFirst);
}

export function removeEntry(list: SongEntry[], id: ID): SongEntry[] {
  return list.filter((e) => e.id !== id);
}

/** True when two lists show the same rows in the same order (after a rescan). */
export function sameEntries(a: SongEntry[], b: SongEntry[]): boolean {
  const same = (e: SongEntry, f: SongEntry) =>
    e.id === f.id && e.title === f.title && e.updatedAt === f.updatedAt && e.createdAt === f.createdAt && e.firstLine === f.firstLine && e.parts === f.parts && e.chords === f.chords && e.bandId === f.bandId;
  return a.length === b.length && a.every((e, i) => same(e, b[i]!));
}

/**
 * Leaving the editor (`goLibrary`). A blank song is thrown away: dropped if it
 * was never written, deleted with no toast if it was. Anything else is kept.
 */
export type LeaveAction = 'keep' | 'drop' | 'delete';
export function leaveAction(song: Song, written: boolean): LeaveAction {
  if (!isBlankSong(song)) return 'keep';
  return written ? 'delete' : 'drop';
}

/** The toast after a delete. */
export function deletedToast(song: Pick<Song, 'title'>): string {
  return `Deleted “${displayTitle(song)}”`;
}

/** The row's small line (prototype `libHTML` meta): "3 parts · 5 chords · 2 h ago", or "Edited 2 h ago" before the summary is known. */
export function rowMeta(entry: SongEntry, now: number): string {
  const when = ago(entry.updatedAt, now);
  return entry.parts === undefined || entry.chords === undefined ? `Edited ${when}` : `${summaryText({ parts: entry.parts, chords: entry.chords })} · ${when}`;
}

/** How long ago, in the prototype's words (`ago`). */
export function ago(t: number, now: number): string {
  const m = Math.round((now - t) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : d + ' days ago';
}

/** The line under "My Songs" (`libSub`): the count, then where songs are kept. */
export function librarySubtitle(count: number, status: SaveStatus): string {
  const where = { saved: 'saved on this device', saving: 'saving on this device…', error: "couldn't save. Will retry" }[status];
  return (count ? count + (count === 1 ? ' song · ' : ' songs · ') : '') + where;
}

/** The first letter or digit of the title for the cover, or a note. */
export function coverLetter(song: Pick<Song, 'title'>): string {
  return (displayTitle(song).match(/[A-Za-z0-9]/) ?? ['♪'])[0].toUpperCase();
}

const COVERS: [string, string][] = [
  ['#D6246A', '#FFFFFF'],
  ['#6A4BF0', '#FFFFFF'],
  ['#FFC93C', '#2A1438'],
  ['#17855F', '#FFFFFF'],
];
/** The cover's colors and tilt, fixed per song id (prototype `libHTML`). */
export function coverStyle(id: ID): { bg: string; fg: string; tilt: number } {
  const h = Array.from(id).reduce((a, c) => a + c.charCodeAt(0), 0);
  const [bg, fg] = COVERS[h % COVERS.length]!;
  return { bg, fg, tilt: h % 2 ? 3 : -3 };
}

/** An album's cover colours: the same four as the song covers, by the album's colour name. */
export function albumCover(albumColor: AlbumColor): { bg: string; fg: string } {
  const [bg, fg] = COVERS[ALBUM_COLORS.indexOf(albumColor)] ?? COVERS[0]!;
  return { bg, fg };
}

/** "1 track", "3 tracks". */
export function trackCountLabel(count: number): string {
  return count === 1 ? '1 track' : `${count} tracks`;
}

/**
 * Where a song goes to move one place up or down among the tracks that show (the input of `moveTrack`). A deleted
 * song's id can sit between two shown tracks; the song moves past it, so each press changes what the songwriter sees.
 * null at either end of the shown tracks.
 */
export function stepMove(album: Album, shownIds: readonly ID[], songId: ID, dir: -1 | 1): { songId: ID; to: number } | null {
  const at = shownIds.indexOf(songId);
  const neighbour = shownIds[at + dir];
  if (at < 0 || neighbour === undefined) return null;
  return { songId, to: album.trackIds.indexOf(neighbour) };
}
