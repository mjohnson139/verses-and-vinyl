/**
 * Loads the library for the Ask sheet (epic #137, #148): every song and album, once the autosave has written
 * everything. A full song is read again only when the index says it changed, so a second ask in a big library
 * reads no files. Songs that cannot be read are counted, not hidden.
 */
import type { Album, AppState, Band, ID, Song } from '@verses-and-vinyl/domain';
import type { Committed } from '../store/commitState';

export interface LoadedLibrary {
  state: AppState;
  /** How many songs in the index could not be loaded (a damaged file). */
  unreadable: number;
}

/** A save has not reached the disk (or failed), so a helper change could be overwritten later. */
export class NotSavedError extends Error {
  constructor() {
    super('not saved yet');
  }
}

export interface LibraryDeps {
  autosave: { flushAll(): Promise<void>; hasUnsaved(): boolean };
  store: { listSongs(): Promise<{ id: ID; updatedAt: number }[]>; loadSong(id: ID): Promise<Song | null> };
}

/** The loader takes the albums and bands as they are at the call, so a change made while it reads is not missed. */
export function createLibraryLoader(deps: LibraryDeps): (albums: () => Album[], bands?: () => Band[]) => Promise<LoadedLibrary> {
  const cache = new Map<ID, { updatedAt: number; song: Song }>();
  return async (albums, bands) => {
    await deps.autosave.flushAll();
    if (deps.autosave.hasUnsaved()) throw new NotSavedError();
    // The index is read after the flush, so its updatedAt is what is on the disk now.
    const index = await deps.store.listSongs();
    const loaded = await Promise.all(
      index.map(async (e) => {
        const hit = cache.get(e.id);
        if (hit && hit.updatedAt === e.updatedAt) return hit.song;
        const song = await deps.store.loadSong(e.id).catch(() => null);
        if (song) cache.set(e.id, { updatedAt: e.updatedAt, song });
        return song;
      }),
    );
    const ids = new Set(index.map((e) => e.id));
    for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
    const songs = loaded.filter((s): s is Song => !!s);
    return { state: { songs, albums: albums(), ...(bands ? { bands: bands() } : {}) }, unreadable: loaded.length - songs.length };
  };
}

/**
 * After the app's `commitState`: forget any unsaved copy of every song it saved or deleted, so a later autosave
 * retry can never write an old copy over the helper's change, or over a deleted song's tombstone.
 */
export async function discardCommitted(autosave: { discard(id: ID): Promise<unknown> }, done: Committed): Promise<void> {
  await Promise.all([...done.savedSongs, ...done.deletedSongs].map((id) => autosave.discard(id)));
}
