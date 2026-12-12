/**
 * Drag to reorder on the album screen: the rules, apart from the gesture.
 * Rows have a fixed height, so the drop place follows from the drag distance.
 * The functions with 'worklet' also run on the UI thread, inside the gesture.
 */
import { moveTrack } from '@verses-and-vinyl/domain';
import type { Album, ID } from '@verses-and-vinyl/domain';

/** The row where a row dragged `offset` pixels from place `from` would land (rows `pitch` pixels apart). */
export function dropIndex(from: number, offset: number, pitch: number, count: number): number {
  'worklet';
  const to = Math.round(from + offset / pitch);
  return Math.max(0, Math.min(count - 1, to));
}

/** How far a row that is not dragged slides while row `from` is over place `to`. */
export function rowShift(index: number, from: number, to: number, pitch: number): number {
  'worklet';
  if (index > from && index <= to) return -pitch;
  if (index < from && index >= to) return pitch;
  return 0;
}

/**
 * Moves the track shown at `from` to where the track shown at `to` is. The shown list skips deleted
 * songs, so the places in `album.trackIds` can differ; the move uses each shown song's own place.
 */
export function moveShownTrack(album: Album, shownIds: readonly ID[], from: number, to: number): Album {
  const a = shownIds[from];
  const b = shownIds[to];
  if (a === undefined || b === undefined) return album;
  return moveTrack(album, album.trackIds.indexOf(a), album.trackIds.indexOf(b));
}

/** The step a screen reader's "Move up" or "Move down" action asks for. */
export function stepOfAction(name: string): -1 | 1 | null {
  return name === 'moveUp' ? -1 : name === 'moveDown' ? 1 : null;
}
