import { createAlbum, createSong } from '@verses-and-vinyl/domain';
import type { Album, IdFactory, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { songEntry } from '../core';
import { libraryState, onActionRejected, REJECTED_TEXT, runAction, runSongAction, tryRunSongAction } from '../actions';

const counter = (): IdFactory => {
  let n = 0;
  return () => `id${++n}`;
};
const song = (): Song => createSong(1, counter());
const firstLine = (s: Song) => Object.values(s.sections)[0]!.lines[0]!;
const ref = (s: Song) => ({ sectionId: Object.keys(s.sections)[0]!, lineId: firstLine(s).id });

describe('runAction', () => {
  it('runs a catalog action with the time and ids it is given', () => {
    const r = runAction({ songs: [], albums: [] }, 'newSong', { title: 'Hi' }, { now: 77, makeId: counter() });
    expect(r.ok && r.state.songs[0]).toMatchObject({ title: 'Hi', updatedAt: 77 });
  });

  it('gives a reason for a rejected call and changes nothing', () => {
    const state = { songs: [song()], albums: [] };
    expect(runAction(state, 'renameSong', { songId: 'nope', title: 'x' })).toEqual({ ok: false, reason: 'No song with id "nope".' });
    expect(runAction(state, 'noSuchAction', {})).toMatchObject({ ok: false });
  });
});

describe('runSongAction', () => {
  it('fills in the song id and stamps the time', () => {
    const s = song();
    const next = runSongAction(s, 'renameSong', { title: 'Paper Planets' }, { now: 50 });
    expect(next).toMatchObject({ id: s.id, title: 'Paper Planets', updatedAt: 50 });
  });

  it('gives back the same object when the action changes nothing', () => {
    const s = song();
    expect(runSongAction(s, 'setKey', { key: '' })).toBe(s);
  });

  it('gives back the same song for a rejected call, and null from tryRunSongAction', () => {
    const s = song();
    const bad = { ...ref(s), lineId: 'gone' };
    expect(runSongAction(s, 'setLineText', { ...bad, text: 'x' })).toBe(s);
    expect(tryRunSongAction(s, 'setLineText', { ...bad, text: 'x' })).toBeNull();
  });

  it('uses the given id factory for new ids', () => {
    const s = song();
    const next = runSongAction(s, 'splitLine', { ...ref(s), at: 0 }, { makeId: () => 'fresh' });
    expect(next.sections[Object.keys(next.sections)[0]!]!.lines.map((l) => l.id)).toContain('fresh');
  });
});

describe('libraryState', () => {
  it('makes a song for each entry, with its id, title and time, for album actions to check ids against', () => {
    const album = createAlbum('Road', 1, { makeId: () => 'a1' })!;
    const state = libraryState([{ id: 's1', title: 'One', updatedAt: 5 }], [album]);
    expect(state.songs).toMatchObject([{ id: 's1', title: 'One', updatedAt: 5 }]);
    const r = runAction(state, 'addToAlbum', { albumId: 'a1', songIds: ['s1'] }, { now: 9 });
    expect(r.ok && (r.state.albums[0] as Album).trackIds).toEqual(['s1']);
    expect(runAction(state, 'addToAlbum', { albumId: 'a1', songIds: ['gone'] }).ok).toBe(false);
  });
});

describe('rejection notice', () => {
  it('tells the listeners when runAction or runSongAction is rejected, but not tryRunSongAction', async () => {
    const seen: string[] = [];
    const stop = onActionRejected((t) => seen.push(t));
    const s = song();
    tryRunSongAction(s, 'setLineText', { sectionId: 'x', lineId: 'y', text: 'a' });
    await Promise.resolve();
    expect(seen).toEqual([]);
    runSongAction(s, 'setLineText', { sectionId: 'x', lineId: 'y', text: 'a' });
    runAction({ songs: [], albums: [] }, 'noSuchAction', {});
    await Promise.resolve();
    expect(seen).toEqual([REJECTED_TEXT, REJECTED_TEXT]);
    stop();
  });
});

describe('runSongAction with bands (#214)', () => {
  const band = { id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };

  it('links a song to a band it is told about, and refuses an unknown one', () => {
    const song = createSong(0);
    expect(runSongAction(song, 'setBand', { bandId: 'b1' }, undefined, [band]).bandId).toBe('b1');
    expect(tryRunSongAction(song, 'setBand', { bandId: 'b1' })).toBeNull();
  });

  it('the library row keeps the band link, for "Used in N songs"', () => {
    expect(songEntry({ ...createSong(0), bandId: 'b1' }).bandId).toBe('b1');
    expect(songEntry(createSong(0))).not.toHaveProperty('bandId');
  });
});
