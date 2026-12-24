import type { AppState, ID, Song } from '@verses-and-vinyl/domain';
import { isStandIn } from './actions';
import type { Store } from './core';

export type StateWriter = Pick<Store, 'saveSong' | 'deleteSong' | 'saveAlbum' | 'deleteAlbum' | 'saveBand' | 'deleteBand'>;

export interface Committed {
  savedSongs: ID[];
  deletedSongs: ID[];
  savedAlbums: ID[];
  deletedAlbums: ID[];
  savedBands: ID[];
  deletedBands: ID[];
}

/**
 * Writes what an action changed: the difference between two states. A song, band or album that is a new
 * object (or new) is saved; one that is gone is deleted (the store writes a tombstone). Objects that
 * are the same in both states are not written. The order: (1) songs that are new or changed,
 * (2) bands saved, (3) albums saved or deleted, (4) bands deleted, (5) songs deleted. A crash in between
 * never leaves an album that lists a song with no file, and a band delete (which copies the players into
 * its songs) writes those songs before the band tombstone, so no song is left without its players.
 * Bands are left alone when the new state has no `bands`. A stand-in song (`libraryState`) that is new or
 * changed is never written: this throws before any write.
 */
export async function commitState(store: StateWriter, before: AppState, after: AppState): Promise<Committed> {
  const songBefore = new Map(before.songs.map((s) => [s.id, s]));
  const albumBefore = new Map(before.albums.map((a) => [a.id, a]));
  const songIds = new Set(after.songs.map((s) => s.id));
  const albumIds = new Set(after.albums.map((a) => a.id));
  // No `bands` after: the caller does not track bands, so leave them alone. No `bands` before: none were known, so each is new.
  const bands = after.bands ? { before: before.bands ?? [], after: after.bands } : { before: [], after: [] };
  const bandBefore = new Map(bands.before.map((b) => [b.id, b]));
  const bandIds = new Set(bands.after.map((b) => b.id));
  const done: Committed = { savedSongs: [], deletedSongs: [], savedAlbums: [], deletedAlbums: [], savedBands: [], deletedBands: [] };

  const savedSongs = after.songs.filter((s): s is Song => songBefore.get(s.id) !== s);
  if (savedSongs.some(isStandIn)) throw new Error('commitState: a stand-in song from libraryState must not be written.');
  // A band delete copies its players into the songs that use it (domain deleteBand). Stand-ins have no band link, so
  // that copy would miss songs: refuse before any write, so no song loses its sound (R5).
  const deletesBand = [...bandBefore.keys()].some((id) => !bandIds.has(id));
  if (deletesBand && before.songs.some(isStandIn)) throw new Error('commitState: a band delete needs the real songs, not libraryState stand-ins.');

  for (const song of savedSongs) {
    await store.saveSong(song);
    done.savedSongs.push(song.id);
  }
  for (const band of bands.after.filter((b) => bandBefore.get(b.id) !== b)) {
    await store.saveBand(band);
    done.savedBands.push(band.id);
  }
  for (const album of after.albums.filter((a) => albumBefore.get(a.id) !== a)) {
    await store.saveAlbum(album);
    done.savedAlbums.push(album.id);
  }
  for (const id of albumBefore.keys()) {
    if (albumIds.has(id)) continue;
    await store.deleteAlbum(id);
    done.deletedAlbums.push(id);
  }
  for (const id of bandBefore.keys()) {
    if (bandIds.has(id)) continue;
    await store.deleteBand(id);
    done.deletedBands.push(id);
  }
  for (const id of songBefore.keys()) {
    if (songIds.has(id)) continue;
    await store.deleteSong(id);
    done.deletedSongs.push(id);
  }
  return done;
}
