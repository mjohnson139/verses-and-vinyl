import type { AppState, ID, Song } from '@verses-and-vinyl/domain';
import { isStandIn } from './actions';
import type { Store } from './core';

export type StateWriter = Pick<Store, 'saveSong' | 'deleteSong' | 'saveAlbum' | 'deleteAlbum'>;

export interface Committed {
  savedSongs: ID[];
  deletedSongs: ID[];
  savedAlbums: ID[];
  deletedAlbums: ID[];
}

/**
 * Writes what an action changed: the difference between two states. A song or album that is a new
 * object (or new) is saved; one that is gone is deleted (the store writes a tombstone). Objects that
 * are the same in both states are not written. The order: (1) songs that are new or changed,
 * (2) albums saved or deleted, (3) songs deleted last. A crash in between never leaves an album that
 * lists a song with no file. A stand-in song (`libraryState`) that is new or changed is never written:
 * this throws before any write.
 */
export async function commitState(store: StateWriter, before: AppState, after: AppState): Promise<Committed> {
  const songBefore = new Map(before.songs.map((s) => [s.id, s]));
  const albumBefore = new Map(before.albums.map((a) => [a.id, a]));
  const songIds = new Set(after.songs.map((s) => s.id));
  const albumIds = new Set(after.albums.map((a) => a.id));
  const done: Committed = { savedSongs: [], deletedSongs: [], savedAlbums: [], deletedAlbums: [] };

  const savedSongs = after.songs.filter((s): s is Song => songBefore.get(s.id) !== s);
  if (savedSongs.some(isStandIn)) throw new Error('commitState: a stand-in song from libraryState must not be written.');

  for (const song of savedSongs) {
    await store.saveSong(song);
    done.savedSongs.push(song.id);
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
  for (const id of songBefore.keys()) {
    if (songIds.has(id)) continue;
    await store.deleteSong(id);
    done.deletedSongs.push(id);
  }
  return done;
}
