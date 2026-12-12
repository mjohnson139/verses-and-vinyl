import { makeRow, type AppState } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { appliedText, ASK_CHIPS, boxFill, changedWhileWorking, chipFill, droppedLine, errorText, initialKeeps, keptCount, MAKE_ALBUM_TEXT, rowView, withKeeps } from '../askModel';
import { ERROR_COPY } from '../songChat';
import { BLUE, fixtureLibrary, NIGHT, OLD, ROAD } from './fixtures/appHelperAsks';

describe('chips', () => {
  it('has the five chips, with the text they put in the box', () => {
    expect(ASK_CHIPS.map((c) => c.label)).toEqual(['Make an album called …', 'Put my … songs on an album', 'New song in D, folk, slow', 'Start a song on G C Em D', 'Which songs are unfinished?']);
    expect(chipFill(ASK_CHIPS[0]!)).toEqual({ text: MAKE_ALBUM_TEXT, cursor: MAKE_ALBUM_TEXT.length });
    expect(MAKE_ALBUM_TEXT).toBe('Make an album called ');
  });
  it('puts the cursor of "Put my … songs" between the two spaces', () => {
    const fill = chipFill(ASK_CHIPS[1]!);
    expect(fill.text).toBe('Put my  songs on an album');
    expect(fill.text.slice(0, fill.cursor)).toBe('Put my ');
    expect(fill.text.slice(fill.cursor)).toBe(' songs on an album');
  });
  it('puts the cursor at the end of the other chips', () => {
    for (const chip of ASK_CHIPS.slice(2)) expect(chipFill(chip).cursor).toBe(chip.text.length);
  });
  it('keeps the cursor inside the text', () => {
    expect(boxFill('abc', 99).cursor).toBe(3);
    expect(boxFill('abc', -4).cursor).toBe(0);
  });
});

describe('words', () => {
  it('says how many changes were dropped, or nothing', () => {
    expect(droppedLine(0)).toBeNull();
    expect(droppedLine(1)).toBe('1 change could not be made');
    expect(droppedLine(3)).toBe('3 changes could not be made');
  });
  it('says how many changes were applied', () => {
    expect(appliedText(1)).toBe('Applied 1 change');
    expect(appliedText(2)).toBe('Applied 2 changes');
  });
  it('uses the song chat error copy', () => {
    expect(errorText('offline')).toBe(ERROR_COPY.offline);
    expect(errorText('bad_key')).toBe(ERROR_COPY.bad_key);
  });
});

describe('rows', () => {
  const state = fixtureLibrary();
  const make = (name: string, input: object) => makeRow('r1', name, input, state);

  it('marks a delete as Skip, and a plain change as Keep', () => {
    const del = make('deleteSong', { songId: OLD });
    expect(rowView(del)).toMatchObject({ startsSkipped: true, mark: 'Deletes. Starts as Skip.' });
    const rename = make('renameSong', { songId: BLUE, title: 'Blue' });
    expect(rowView(rename)).toMatchObject({ startsSkipped: false, mark: null });
  });
  it('marks a change that takes out words', () => {
    const row = make('removeChord', { songId: BLUE, sectionId: 'x', lineId: 'y', chordId: 'z' });
    expect(rowView(row)).toMatchObject({ startsSkipped: true, mark: 'Takes out words. Starts as Skip.' });
  });
  it('starts each row as its own keep, and counts and applies the choices', () => {
    const rows = [make('deleteSong', { songId: OLD }), { ...make('renameSong', { songId: BLUE, title: 'Blue' }), id: 'r2' }];
    const keeps = initialKeeps(rows);
    expect(keeps).toEqual({ r1: false, r2: true });
    expect(keptCount(rows, keeps)).toBe(1);
    const turned = { ...keeps, r1: true, r2: false };
    expect(withKeeps(rows, turned).map((r) => r.keep)).toEqual([true, false]);
    expect(keptCount(rows, turned)).toBe(1);
  });
});

describe('changedWhileWorking', () => {
  const base = fixtureLibrary();
  const rename = makeRow('r1', 'renameSong', { songId: BLUE, title: 'Blue' }, base);
  const touch = (state: AppState, id: string): AppState => ({ ...state, songs: state.songs.map((s) => (s.id === id ? { ...s, updatedAt: s.updatedAt + 5 } : s)) });

  it('is false when nothing changed', () => {
    expect(changedWhileWorking(base, base, [rename])).toBe(false);
  });
  it('is true when a song that a kept row names changed', () => {
    expect(changedWhileWorking(base, touch(base, BLUE), [rename])).toBe(true);
  });
  it('is false when only a song that no kept row names changed', () => {
    expect(changedWhileWorking(base, touch(base, NIGHT), [rename])).toBe(false);
  });
  it('is false when the row that names the song is skipped', () => {
    expect(changedWhileWorking(base, touch(base, BLUE), [{ ...rename, keep: false }])).toBe(false);
  });
  it('is true when an album that a kept row names was changed', () => {
    const add = makeRow('r1', 'addToAlbum', { albumId: ROAD, songIds: [BLUE] }, base);
    const current = { ...base, albums: base.albums.map((a) => (a.id === ROAD ? { ...a, updatedAt: a.updatedAt + 1 } : a)) };
    expect(changedWhileWorking(base, current, [add])).toBe(true);
  });
});
