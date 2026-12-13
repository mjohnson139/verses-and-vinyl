/**
 * The two steps of the Ask sheet that are not screen code (epic #137, #148): run an ask, and apply the kept
 * rows. Every dependency comes in as an argument, so a test can run them without a screen or a store. This file
 * writes nothing itself: `commit` is the app's `commitState`.
 */
import { applyProposal, type AppState, type IdFactory, type Album, type ProposalRow, type Song } from '@verses-and-vinyl/domain';
import { askHelper } from './appHelper';
import type { ToolProvider } from './chatProvider';
import { errorText } from './askModel';
import { NotSavedError, type LoadedLibrary } from './askLibrary';
import { UNSAVED_CHANGES } from '../library/backup';

export interface AskReview {
  text: string;
  rows: ProposalRow[];
  /** How many calls the helper made that could not be proposed. */
  dropped: number;
  /** The state the helper worked on, and the state when it finished. */
  base: AppState;
  current: AppState;
  /** Songs that could not be read, so the helper never saw them. */
  unreadable: number;
}

export type AskOutcome =
  | { kind: 'review'; review: AskReview }
  | { kind: 'error'; message: string }
  /** The songwriter pressed Stop. */
  | { kind: 'stopped' };

export interface AskDeps {
  provider: ToolProvider;
  /** Every song and album, after the autosave has written everything. Throws `NotSavedError` when it could not. */
  loadState: () => Promise<LoadedLibrary>;
  /** When each song was made, by id. */
  createdAt: () => Record<string, number>;
  now: () => number;
  makeId: IdFactory;
}

export async function runAskFlow(deps: AskDeps, ask: string, signal: AbortSignal, onText?: (textSoFar: string) => void): Promise<AskOutcome> {
  try {
    const { state, unreadable } = await deps.loadState();
    if (signal.aborted) return { kind: 'stopped' };
    const result = await askHelper({ ask, state, unreadable, provider: deps.provider, now: deps.now(), makeId: deps.makeId, signal, onText, createdAt: deps.createdAt() });
    if (signal.aborted) return { kind: 'stopped' };
    if (!result.ok) return result.code === 'aborted' ? { kind: 'stopped' } : { kind: 'error', message: errorText(result.code) };
    const { state: current } = await deps.loadState();
    return { kind: 'review', review: { text: result.text, rows: result.rows, dropped: result.dropped.length, base: result.base, current, unreadable } };
  } catch (e) {
    if (e instanceof NotSavedError) return { kind: 'error', message: UNSAVED_CHANGES };
    return { kind: 'error', message: errorText('failed') };
  }
}

/** What Apply changed, as the items before and after, so Undo and Redo can put them back. */
export interface AskStep {
  before: AppState;
  after: AppState;
}

export type ApplyOutcome =
  | { kind: 'applied'; applied: number; /** Kept rows left out because their song or album changed. */ skipped: number; before: AppState; after: AppState; step: AskStep }
  | { kind: 'nothing' }
  | { kind: 'notSaved' };

export interface ApplyDeps {
  loadState: () => Promise<LoadedLibrary>;
  /** The app's `commitState`: writes what changed between the two states. */
  commit: (before: AppState, after: AppState) => Promise<void>;
  now: () => number;
  makeId: IdFactory;
}

/** True when a string anywhere in the row's input (an id) is one of `ids`. */
function touches(input: unknown, ids: ReadonlySet<string>, depth = 0): boolean {
  if (typeof input === 'string') return ids.has(input);
  if (depth >= 4 || typeof input !== 'object' || input === null) return false;
  return Object.values(input).some((v) => touches(v, ids, depth + 1));
}

/**
 * Runs the kept rows on the library as it is now, writes the result once, and returns the one undo step.
 * A kept row that names a song or album that changed since the helper started is left out and counted.
 */
export async function runApplyFlow(deps: ApplyDeps, review: AskReview, rows: readonly ProposalRow[]): Promise<ApplyOutcome> {
  let before: AppState;
  try {
    ({ state: before } = await deps.loadState());
  } catch (e) {
    if (e instanceof NotSavedError) return { kind: 'notSaved' };
    throw e;
  }
  const ctx = { now: deps.now(), makeId: deps.makeId };
  const { changedSince } = applyProposal(before, rows, ctx, review.base);
  const changed = new Set([...changedSince.songs, ...changedSince.albums]);
  const left = changed.size === 0 ? rows : rows.map((r) => (r.keep && touches(r.input, changed) ? { ...r, keep: false } : r));
  const skipped = rows.filter((r) => r.keep).length - left.filter((r) => r.keep).length;
  const result = applyProposal(before, left, ctx);
  if (result.applied.length === 0 || result.state === before) return { kind: 'nothing' };
  await deps.commit(before, result.state);
  return { kind: 'applied', applied: result.applied.length, skipped, before, after: result.state, step: askStep(before, result.state) };
}

/** Only the songs and albums that differ, so a step in the history holds just what it changed. */
export function askStep(before: AppState, after: AppState): AskStep {
  const differs = <T extends { id: string }>(a: T[], b: T[]) => {
    const ma = new Map(a.map((x) => [x.id, x]));
    const mb = new Map(b.map((x) => [x.id, x]));
    const ids = new Set([...ma.keys(), ...mb.keys()]);
    const changed = [...ids].filter((id) => ma.get(id) !== mb.get(id));
    return { from: changed.flatMap((id) => (ma.has(id) ? [ma.get(id)!] : [])), to: changed.flatMap((id) => (mb.has(id) ? [mb.get(id)!] : [])) };
  };
  const songs = differs<Song>(before.songs, after.songs);
  const albums = differs<Album>(before.albums, after.albums);
  return { before: { songs: songs.from, albums: albums.from }, after: { songs: songs.to, albums: albums.to } };
}

/**
 * The state with a step undone (`direction` 'undo') or done again ('redo'): each item the step touched goes back
 * to its other version. An item that changed since the step ran (its updatedAt is not the step's) is left alone,
 * so Undo never writes over words typed later.
 */
export function stepOnto(current: AppState, step: AskStep, direction: 'undo' | 'redo'): AppState {
  const [from, to] = direction === 'undo' ? [step.after, step.before] : [step.before, step.after];
  return { songs: swap(current.songs, from.songs, to.songs), albums: swap(current.albums, from.albums, to.albums) };
}

function swap<T extends { id: string; updatedAt: number }>(current: T[], from: T[], to: T[]): T[] {
  const fromBy = new Map(from.map((x) => [x.id, x]));
  const toBy = new Map(to.map((x) => [x.id, x]));
  const ids = new Set([...fromBy.keys(), ...toBy.keys()]);
  const out = new Map(current.map((x) => [x.id, x]));
  for (const id of ids) {
    // The item as the step left it must still be what is there now.
    if (out.get(id)?.updatedAt !== fromBy.get(id)?.updatedAt) continue;
    const next = toBy.get(id);
    if (next) out.set(id, next);
    else out.delete(id);
  }
  return [...out.values()];
}
