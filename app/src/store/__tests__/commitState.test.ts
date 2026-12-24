import { createAlbum, createBand, createSong, deleteBand, setBand } from '@verses-and-vinyl/domain';
import type { AppState, IdFactory } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { libraryState, runAction } from '../actions';
import { commitState } from '../commitState';
import { createStore } from '../core';
import { createMemoryFs } from '../memoryFs';
import type { StateWriter } from '../commitState';

const counter = (prefix: string): IdFactory => {
  let n = 0;
  return () => `${prefix}${++n}`;
};

/** A store that records the calls. */
function recorder() {
  const calls: string[] = [];
  const store: StateWriter = {
    saveSong: async (s) => void calls.push(`saveSong ${s.id}`),
    deleteSong: async (id) => void calls.push(`deleteSong ${id}`),
    saveAlbum: async (a) => void calls.push(`saveAlbum ${a.id}`),
    deleteAlbum: async (id) => void calls.push(`deleteAlbum ${id}`),
    saveBand: async (b) => void calls.push(`saveBand ${b.id}`),
    deleteBand: async (id) => void calls.push(`deleteBand ${id}`),
  };
  return { calls, store };
}

const s1 = createSong(1, counter('a'));
const s2 = createSong(1, counter('b'));
const album = createAlbum('Road', 1, { makeId: () => 'al1', trackIds: [s1.id, s2.id] })!;
const state: AppState = { songs: [s1, s2], albums: [album] };

describe('commitState', () => {
  it('writes nothing for the same state', async () => {
    const { calls, store } = recorder();
    expect(await commitState(store, state, { ...state })).toEqual({ savedSongs: [], deletedSongs: [], savedAlbums: [], deletedAlbums: [], savedBands: [], deletedBands: [] });
    expect(calls).toEqual([]);
  });

  it('saves only the song that changed', async () => {
    const { calls, store } = recorder();
    const r = runAction(state, 'renameSong', { songId: s1.id, title: 'New' });
    if (!r.ok) throw new Error(r.reason);
    await commitState(store, state, r.state);
    expect(calls).toEqual([`saveSong ${s1.id}`]);
  });

  it('writes the albums and a tombstone for a deleted song', async () => {
    const { calls, store } = recorder();
    const r = runAction(state, 'deleteSong', { songId: s1.id });
    if (!r.ok) throw new Error(r.reason);
    const done = await commitState(store, state, r.state);
    expect(calls).toEqual(['saveAlbum al1', `deleteSong ${s1.id}`]);
    expect(done).toMatchObject({ savedAlbums: ['al1'], deletedSongs: [s1.id] });
  });

  it('saves a new song and a new album, and deletes a deleted album', async () => {
    const { calls, store } = recorder();
    const made = runAction(state, 'createAlbum', { name: 'Set', songIds: [s1.id] }, { makeId: () => 'al2' });
    if (!made.ok) throw new Error(made.reason);
    await commitState(store, state, made.state);
    expect(calls).toEqual(['saveAlbum al2']);
    calls.length = 0;
    const gone = runAction(state, 'deleteAlbum', { albumId: 'al1' });
    if (!gone.ok) throw new Error(gone.reason);
    await commitState(store, state, gone.state);
    expect(calls).toEqual(['deleteAlbum al1']);
    calls.length = 0;
    await commitState(store, { songs: [], albums: [] }, { songs: [s1], albums: [] });
    expect(calls).toEqual([`saveSong ${s1.id}`]);
  });

  it('writes songs first, then albums, then song deletes', async () => {
    const { calls, store } = recorder();
    const fresh = createSong(1, counter('n'));
    const after: AppState = { songs: [s2, fresh], albums: [{ ...album, trackIds: [s2.id] }, { ...album, id: 'al9' }] };
    await commitState(store, { songs: [s1, s2], albums: [album, { ...album, id: 'al8' }] }, after);
    expect(calls).toEqual([`saveSong ${fresh.id}`, 'saveAlbum al1', 'saveAlbum al9', 'deleteAlbum al8', `deleteSong ${s1.id}`]);
  });

  describe('stand-in songs from libraryState', () => {
    const entries = [s1, s2].map((s) => ({ id: s.id, title: s.title, updatedAt: s.updatedAt }));
    const lib = libraryState(entries, [album]);
    const calls: [string, object][] = [
      ['createAlbum', { name: 'Set', songIds: [s1.id] }],
      ['renameAlbum', { albumId: 'al1', name: 'New' }],
      ['setAlbumColor', { albumId: 'al1', color: 'violet' }],
      ['addToAlbum', { albumId: 'al1', songIds: [s1.id], at: 0 }],
      ['removeFromAlbum', { albumId: 'al1', songId: s1.id }],
      ['moveTrack', { albumId: 'al1', songId: s1.id, to: 1 }],
      ['deleteAlbum', { albumId: 'al1' }],
      ['deleteSong', { songId: s1.id }],
    ];
    it.each(calls)('%s writes no song', async (name, input) => {
      const { calls: written, store } = recorder();
      const r = runAction(lib, name, input);
      if (!r.ok) throw new Error(r.reason);
      await commitState(store, lib, r.state);
      expect(written.filter((c) => c.startsWith('saveSong'))).toEqual([]);
    });

    it('R5: throws before any write when a band is deleted from a state with stand-ins', async () => {
      const { calls: written, store } = recorder();
      const band = { id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
      await expect(commitState(store, { ...lib, bands: [band] }, { ...lib, bands: [] })).rejects.toThrow(/stand-ins/);
      expect(written).toEqual([]);
    });

    it('saves each band when the old state had no bands list', async () => {
      const { calls: written, store } = recorder();
      const band = { id: 'b1', name: 'The Porch', players: [], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
      await commitState(store, lib, { ...lib, bands: [band] });
      expect(written.filter((c) => c.startsWith('saveBand'))).toHaveLength(1);
    });

    it('throws before any write when a stand-in is changed by an action', async () => {
      const { calls: written, store } = recorder();
      const r = runAction(lib, 'renameSong', { songId: s1.id, title: 'x' });
      if (!r.ok) throw new Error(r.reason);
      await expect(commitState(store, lib, r.state)).rejects.toThrow(/stand-in/);
      expect(written).toEqual([]);
    });

    it('lets a stand-in be deleted, and one that did not change pass', async () => {
      const { calls: written, store } = recorder();
      await commitState(store, lib, { songs: [lib.songs[0]!], albums: lib.albums });
      expect(written).toEqual([`deleteSong ${s2.id}`]);
    });
  });

  it('stops at the first write that fails', async () => {
    const { store } = recorder();
    const failing: StateWriter = { ...store, saveAlbum: () => Promise.reject(new Error('disk')) };
    const r = runAction(state, 'deleteSong', { songId: s1.id });
    if (!r.ok) throw new Error(r.reason);
    await expect(commitState(failing, state, r.state)).rejects.toThrow('disk');
  });
});

describe('commitState and bands (R5)', () => {
  const band = createBand('Porch', 1, { makeId: () => 'b1', players: [{ instrument: 'banjo', qualities: 'bright' }] })!;
  const songs = [setBand(s1, 'b1'), setBand(s2, 'b1')];
  const before: AppState = { songs, albums: [], bands: [band] };
  const gone = deleteBand(songs, [band], 'b1');
  const after: AppState = { songs: gone.songs, albums: [], bands: gone.bands };

  it('R5: writes the songs a band delete changed before the band tombstone', async () => {
    const { calls, store } = recorder();
    const done = await commitState(store, before, after);
    expect(calls).toEqual([`saveSong ${s1.id}`, `saveSong ${s2.id}`, 'deleteBand b1']);
    expect(done).toMatchObject({ deletedBands: ['b1'], savedSongs: [s1.id, s2.id] });
  });

  it('R5: a crash at the band delete leaves each song with its players', async () => {
    const store = createStore(createMemoryFs(), '/data', { now: () => 9 });
    await store.saveBand(band);
    for (const song of songs) await store.saveSong(song);
    const crashing: StateWriter = { ...store, deleteBand: () => Promise.reject(new Error('crash')) };
    await expect(commitState(crashing, before, after)).rejects.toThrow('crash');
    for (const id of [s1.id, s2.id]) {
      const song = (await store.loadSong(id))!;
      expect(song.players).toEqual(band.players);
      expect(song.bandId).toBeUndefined();
    }
    expect(await store.listBands()).toEqual([band]);
  });

  it('saves a new or changed band after songs and before albums', async () => {
    const { calls, store } = recorder();
    const fresh = createSong(1, counter('n'));
    const renamed = { ...band, name: 'New' };
    await commitState(store, { songs: [s1], albums: [], bands: [band] }, { songs: [s1, fresh], albums: [album], bands: [renamed] });
    expect(calls).toEqual([`saveSong ${fresh.id}`, 'saveBand b1', 'saveAlbum al1']);
  });

  it('leaves bands alone when the new state has none, and saves a band the old state did not list', async () => {
    const { calls, store } = recorder();
    await commitState(store, { songs: [], albums: [], bands: [band] }, { songs: [], albums: [] });
    expect(calls).toEqual([]);
    await commitState(store, { songs: [], albums: [] }, { songs: [], albums: [], bands: [band] });
    expect(calls).toEqual([`saveBand ${band.id}`]);
  });
});
