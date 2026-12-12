import { describe, expect, it } from 'vitest';
import type { Album } from '@verses-and-vinyl/domain';
import { dropIndex, rowShift, shownTrackMove, stepOfAction } from '../dragReorder';
import { runAction } from '../../store/actions';

const album = (trackIds: string[]): Album => ({ id: 'a', name: 'A', color: 'pink', trackIds, updatedAt: 0, schemaVersion: 1 });

describe('dropIndex', () => {
  it('rounds the drag to the nearest row and stays in the list', () => {
    expect(dropIndex(2, 0, 82, 5)).toBe(2);
    expect(dropIndex(2, 40, 82, 5)).toBe(2);
    expect(dropIndex(2, 42, 82, 5)).toBe(3);
    expect(dropIndex(2, -90, 82, 5)).toBe(1);
    expect(dropIndex(2, -5000, 82, 5)).toBe(0);
    expect(dropIndex(2, 5000, 82, 5)).toBe(4);
  });
});

describe('rowShift', () => {
  it('rows between the old and new place slide one row toward the old place', () => {
    expect(rowShift(1, 0, 2, 82)).toBe(-82);
    expect(rowShift(2, 0, 2, 82)).toBe(-82);
    expect(rowShift(3, 0, 2, 82)).toBe(0);
    expect(rowShift(1, 3, 1, 82)).toBe(82);
    expect(rowShift(2, 3, 1, 82)).toBe(82);
    expect(rowShift(0, 3, 1, 82)).toBe(0);
    expect(rowShift(1, 1, 1, 82)).toBe(0);
  });
});

/** The track order after the move, run through the catalog's `moveTrack`. */
function moved(a: Album, move: { songId: string; to: number } | null): string[] | null {
  if (!move) return null;
  const r = runAction({ songs: a.trackIds.map((id) => ({ id, title: '', sections: {}, arrangement: [], updatedAt: 0, schemaVersion: 1 })), albums: [a] }, 'moveTrack', { albumId: a.id, ...move });
  return r.ok ? r.state.albums[0]!.trackIds : null;
}

describe('shownTrackMove', () => {
  it('moves by the shown places', () => {
    expect(moved(album(['a', 'b', 'c', 'd']), shownTrackMove(album(['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 0, 2))).toEqual(['b', 'c', 'a', 'd']);
    expect(moved(album(['a', 'b', 'c', 'd']), shownTrackMove(album(['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 3, 1))).toEqual(['a', 'd', 'b', 'c']);
  });
  it('maps shown places to the places in trackIds when a deleted song sits between', () => {
    const shown = ['a', 'b', 'c'];
    const x = () => album(['a', 'x', 'b', 'c']);
    expect(moved(x(), shownTrackMove(x(), shown, 0, 2))).toEqual(['x', 'b', 'c', 'a']);
    expect(moved(x(), shownTrackMove(x(), shown, 2, 0))).toEqual(['c', 'a', 'x', 'b']);
    expect(moved(x(), shownTrackMove(x(), shown, 1, 0))).toEqual(['b', 'a', 'x', 'c']);
  });
  it('gives nothing when a place is out of range', () => {
    expect(shownTrackMove(album(['a', 'b']), ['a', 'b'], 0, 5)).toBeNull();
    expect(shownTrackMove(album(['a', 'b']), ['a', 'b'], 7, 0)).toBeNull();
  });
});

describe('stepOfAction', () => {
  it('maps the screen reader actions to a step', () => {
    expect(stepOfAction('moveUp')).toBe(-1);
    expect(stepOfAction('moveDown')).toBe(1);
    expect(stepOfAction('activate')).toBeNull();
  });
});
