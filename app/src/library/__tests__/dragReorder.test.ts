import { describe, expect, it } from 'vitest';
import type { Album } from '@verses-and-vinyl/domain';
import { dropIndex, moveShownTrack, rowShift, stepOfAction } from '../dragReorder';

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

describe('moveShownTrack', () => {
  it('moves by the shown places', () => {
    expect(moveShownTrack(album(['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 0, 2).trackIds).toEqual(['b', 'c', 'a', 'd']);
    expect(moveShownTrack(album(['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 3, 1).trackIds).toEqual(['a', 'd', 'b', 'c']);
  });
  it('maps shown places to the places in trackIds when a deleted song sits between', () => {
    const shown = ['a', 'b', 'c'];
    expect(moveShownTrack(album(['a', 'x', 'b', 'c']), shown, 0, 2).trackIds).toEqual(['x', 'b', 'c', 'a']);
    expect(moveShownTrack(album(['a', 'x', 'b', 'c']), shown, 2, 0).trackIds).toEqual(['c', 'a', 'x', 'b']);
    expect(moveShownTrack(album(['a', 'x', 'b', 'c']), shown, 1, 0).trackIds).toEqual(['b', 'a', 'x', 'c']);
  });
  it('keeps the album when nothing moves or a place is out of range', () => {
    const a = album(['a', 'b']);
    expect(moveShownTrack(a, ['a', 'b'], 1, 1)).toBe(a);
    expect(moveShownTrack(a, ['a', 'b'], 0, 5)).toBe(a);
  });
});

describe('stepOfAction', () => {
  it('maps the screen reader actions to a step', () => {
    expect(stepOfAction('moveUp')).toBe(-1);
    expect(stepOfAction('moveDown')).toBe(1);
    expect(stepOfAction('activate')).toBeNull();
  });
});
