/** A deleted band must not come back with an old copy of a song (#215, R5). */
import { hasPlayerText } from '@verses-and-vinyl/domain';
import type { Band, ID, Player, Song } from '@verses-and-vinyl/domain';
import type { AskStep } from '../helper/askFlow';
import { tryRunAction, tryRunSongAction } from '../store/actions';
import type { Store } from '../store/core';

/** Each deleted band, with its players as they were at the delete. Empty when only the tombstone is known. */
export type DeletedBands = ReadonlyMap<ID, readonly Player[]>;

/**
 * A song that comes in (opened, a version restore, Undo, a backup) and names a deleted band: the link goes, and a
 * song with no players of its own gets the band's. `updatedAt` stays, so this does not count as an edit.
 */
export function withoutDeletedBand(song: Song, live: readonly Pick<Band, 'id'>[], deleted: DeletedBands): Song {
  const id = song.bandId;
  if (!id || !deleted.has(id) || live.some((b) => b.id === id)) return song;
  const same = { now: song.updatedAt };
  const unlinked = tryRunSongAction(song, 'setBand', { bandId: null }, same) ?? song;
  const players = deleted.get(id) ?? [];
  if (!players.length || (unlinked.players ?? []).some(hasPlayerText)) return unlinked;
  return tryRunSongAction(unlinked, 'setPlayers', { players: [...players] }, same) ?? unlinked;
}

/** A song held in memory that uses the band, as the delete leaves it: with the band's players. Same `updatedAt`. */
export function keepingPlayers(song: Song, bandId: ID, bands: Band[]): Song {
  if (song.bandId !== bandId) return song;
  const result = tryRunAction({ songs: [song], albums: [], bands }, 'deleteBand', { bandId }, { now: song.updatedAt });
  return result.ok ? result.state.songs[0]! : song;
}

/** Both sides of an Ask Undo step, so Undo and Redo cannot link a song to the deleted band again. */
export function stepKeepingPlayers({ before, after }: AskStep, bandId: ID, bands: Band[]): AskStep {
  const own = (songs: Song[]) => songs.map((s) => keepingPlayers(s, bandId, bands));
  const side = (s: AskStep['before']) => ({ ...s, songs: own(s.songs), bands: s.bands?.filter((b) => b.id !== bandId) });
  return { before: side(before), after: side(after) };
}

/**
 * Every song that uses the band, read in full. The songs are found by reading the files again, since the index can be
 * behind. `openSong` is asked after the reads, as it can be newer than its file. Throws when a song cannot be read.
 */
export async function songsOfBand(store: Pick<Store, 'rescan' | 'loadSong'>, bandId: ID, openSong: () => Song | null): Promise<Song[]> {
  const using = (await store.rescan()).filter((e) => e.bandId === bandId);
  const loaded = await Promise.all(using.map((e) => store.loadSong(e.id)));
  const open = openSong();
  const songs = loaded.flatMap((s) => {
    if (!s) throw new Error('a song of the band could not be read');
    return s.id === open?.id ? [] : [s];
  });
  return open?.bandId === bandId ? [...songs, open] : songs;
}
