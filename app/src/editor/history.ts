/**
 * Undo and redo as a pure stack (prototype: `commit`, `undo`, `redo` and
 * `lastKey`). It is generic over the state it holds; the editor keeps songs.
 *
 * A key names an undo step: consecutive changes with the same key are one
 * step, so a run of typing undoes in one go. A change with no key is a step of
 * its own. The stack lives while a song is open: the screen starts a fresh one
 * per song (prototype `resetEditor`). Nothing here mutates its input.
 */
import type { ID } from '@verses-and-vinyl/domain';

/** The prototype keeps the last 80 steps. */
export const HISTORY_LIMIT = 80;

export interface History<T> {
  /** Earlier states, oldest first; at most HISTORY_LIMIT. */
  readonly past: readonly T[];
  readonly present: T;
  /** Undone states, the next Redo first. */
  readonly future: readonly T[];
  /** The key of the last recorded change; null after a change with no key, and after Undo or Redo. */
  readonly lastKey: string | null;
}

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], lastKey: null };
}

const capped = <T>(states: readonly T[]): readonly T[] => states.slice(-HISTORY_LIMIT);

/**
 * Record `next` as the present (prototype `commit`). A key equal to the last
 * change's key joins that step: the present is replaced and past is unchanged.
 * Otherwise the old present is pushed onto past. The future is cleared.
 */
export function record<T>(history: History<T>, next: T, key?: string | null): History<T> {
  const joins = key != null && key === history.lastKey;
  return {
    past: joins ? history.past : capped([...history.past, history.present]),
    present: next,
    future: [],
    lastKey: key ?? null,
  };
}

/** Step back (prototype `undo`). `restore` is applied to the state that becomes the present. */
export function undo<T>(history: History<T>, restore: (state: T) => T = (s) => s): History<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: restore(previous),
    future: [history.present, ...history.future],
    lastKey: null,
  };
}

/** Step forward (prototype `redo`), the mirror of `undo`. */
export function redo<T>(history: History<T>, restore: (state: T) => T = (s) => s): History<T> {
  if (history.future.length === 0) return history;
  return {
    past: capped([...history.past, history.present]),
    present: restore(history.future[0]!),
    future: history.future.slice(1),
    lastKey: null,
  };
}

export function canUndo<T>(history: History<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: History<T>): boolean {
  return history.future.length > 0;
}

/**
 * What "the same step" means: consecutive changes with the same key are one
 * Undo. The prototype's keys: 'type-' + line id, 'title', setSongField's field
 * name ('bpm', 'key'), 'nudge-' + chord id. Everything else (Enter, a join, a
 * paste, placing, swapping or removing a chord) records with no key and is a
 * step of its own.
 */
export const stepKey = {
  /** Plain typing in one lyric line (also in a linked copy of it: it is the same line). */
  typing: (lineId: ID) => `type:${lineId}`,
  title: 'title',
  tempo: 'bpm',
  songKey: 'key',
  /** Typing or choosing one of the chart details in Details (#264). */
  songInfo: (field: string) => `info:${field}`,
  bars: (sectionId: ID) => `bars:${sectionId}`,
  playNote: (sectionId: ID) => `play-note:${sectionId}`,
  startTime: (occurrenceId: ID) => `start:${occurrenceId}`,
  /** Typing in the Sound box on the Sound tab. */
  sound: 'sound',
  instrumental: 'instrumental',
  /** Typing in one player's fields on the Band card. */
  instrument: (row: number) => `instrument:${row}`,
  qualities: (row: number) => `qualities:${row}`,
  playerName: (row: number) => `player-name:${row}`,
  /** Adding or removing a player row. */
  instrumentRows: 'instrument-rows',
  /** Picking a band for the song. */
  band: 'band',
  nudge: (chordId: ID) => `nudge:${chordId}`,
} as const;
