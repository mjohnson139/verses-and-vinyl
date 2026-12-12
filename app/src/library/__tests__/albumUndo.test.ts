import { createAlbum } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { libraryState, runAction } from '../../store/actions';
import { readyToRun, undoCall } from '../albumUndo';

const entry = (id: string) => ({ id, title: id, updatedAt: 1 });
const album = createAlbum('Road', 1, { makeId: () => 'al1', color: 'gold', trackIds: ['a', 'b', 'c'] })!;
const state = libraryState([entry('a'), entry('b'), entry('c')], [album]);

/** Runs the change, then its Undo, and gives the album after both. */
function roundTrip(name: string, input: { albumId: string; songId?: string; to?: number }) {
  const first = runAction(state, name, input);
  if (!first.ok) throw new Error(first.reason);
  const call = undoCall(state, name, input)!;
  const ready = readyToRun(call, first.state)!;
  const back = runAction(first.state, ready.name, ready.input, ready.ctx);
  if (!back.ok) throw new Error(back.reason);
  return back.state.albums;
}

describe('undoCall', () => {
  it('puts a removed track back in its place', () => {
    expect(roundTrip('removeFromAlbum', { albumId: 'al1', songId: 'b' })[0]!.trackIds).toEqual(['a', 'b', 'c']);
  });
  it('moves a track back', () => {
    expect(roundTrip('moveTrack', { albumId: 'al1', songId: 'a', to: 2 })[0]!.trackIds).toEqual(['a', 'b', 'c']);
  });
  it('makes a deleted album again with its own id, name, colour and tracks', () => {
    expect(roundTrip('deleteAlbum', { albumId: 'al1' })[0]).toMatchObject({ id: 'al1', name: 'Road', color: 'gold', trackIds: ['a', 'b', 'c'] });
  });
  it('has no undo for a rename, and none for an album that is gone', () => {
    expect(undoCall(state, 'renameAlbum', { albumId: 'al1' })).toBeNull();
    expect(undoCall(state, 'deleteAlbum', { albumId: 'zz' })).toBeNull();
  });
  it('does nothing on a second Undo of a deleted album: no copy', () => {
    const gone = runAction(state, 'deleteAlbum', { albumId: 'al1' });
    if (!gone.ok) throw new Error(gone.reason);
    const call = undoCall(state, 'deleteAlbum', { albumId: 'al1' })!;
    const first = readyToRun(call, gone.state)!;
    const back = runAction(gone.state, first.name, first.input, first.ctx);
    if (!back.ok) throw new Error(back.reason);
    expect(readyToRun(call, back.state)).toBeNull();
    expect(back.state.albums).toHaveLength(1);
  });
  it('brings back an album of 300 tracks', () => {
    const ids = Array.from({ length: 300 }, (_, i) => `s${i}`);
    const big = libraryState(ids.map(entry), [createAlbum('Big', 1, { makeId: () => 'big', trackIds: ids })!]);
    const gone = runAction(big, 'deleteAlbum', { albumId: 'big' });
    if (!gone.ok) throw new Error(gone.reason);
    const ready = readyToRun(undoCall(big, 'deleteAlbum', { albumId: 'big' })!, gone.state)!;
    const back = runAction(gone.state, ready.name, ready.input, ready.ctx);
    expect(back.ok && back.state.albums[0]!.trackIds).toHaveLength(300);
  });
  it('drops songs that were deleted since from a restored album', () => {
    const call = undoCall(state, 'deleteAlbum', { albumId: 'al1' })!;
    const later = libraryState([entry('a'), entry('c')], []);
    expect(readyToRun(call, later)!.input).toMatchObject({ songIds: ['a', 'c'] });
  });
});
