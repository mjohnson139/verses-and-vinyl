/**
 * The two steps of the Ask sheet that are not screen code (epic #137, #148): run an ask, and apply the kept
 * rows. Every dependency comes in as an argument, so a test can run them without a screen or a store. This file
 * writes nothing itself: `commit` is the app's `commitState`.
 */
import { applyProposal, type Album, type AppState, type Band, type IdFactory, type ProposalRow, type Song } from '@verses-and-vinyl/domain';
import { askHelper, type AskAbout } from './appHelper';
import type { ToolProvider } from './chatProvider';
import { ASK_COPY, errorText } from './askModel';
import { NotSavedError, type LoadedLibrary } from './askLibrary';
import { UNSAVED_CHANGES } from '../library/backup';
import { tryRunAction } from '../store/actions';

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
  /** The song or band the Ask sheet was opened from. */
  about?: AskAbout;
}

export async function runAskFlow(deps: AskDeps, ask: string, signal: AbortSignal, onText?: (textSoFar: string) => void): Promise<AskOutcome> {
  try {
    const { state, unreadable } = await deps.loadState();
    if (signal.aborted) return { kind: 'stopped' };
    const result = await askHelper({ ask, state, unreadable, provider: deps.provider, now: deps.now(), makeId: deps.makeId, signal, onText, createdAt: deps.createdAt(), about: deps.about });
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

/**
 * True when the step changed this song, or a band that the song uses now or used before or after the step.
 * The step holds only the items it changed. The editor's Undo and Redo take such a step back while the song
 * is open (Matt, 2027-01-01: the toast's Undo worked, the one at the top of the screen did not).
 */
export function stepTouchesSong(step: AskStep, song: Pick<Song, 'id' | 'bandId'>): boolean {
  const was = step.before.songs.find((s) => s.id === song.id);
  const is = step.after.songs.find((s) => s.id === song.id);
  if (was || is) return true;
  if (!song.bandId) return false;
  return [...(step.before.bands ?? []), ...(step.after.bands ?? [])].some((b) => b.id === song.bandId);
}

export type ApplyOutcome =
  | { kind: 'applied'; applied: number; /** Kept rows left out because their song or album changed. */ skipped: number; before: AppState; after: AppState; step: AskStep }
  | { kind: 'nothing' }
  | { kind: 'notSaved' }
  /** A band delete while a song cannot be read: that song could not get the band's players. */
  | { kind: 'unreadable'; message: string };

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
 * A kept row that names a song, album or band that changed since the helper started is left out and counted.
 */
export async function runApplyFlow(deps: ApplyDeps, review: AskReview, rows: readonly ProposalRow[]): Promise<ApplyOutcome> {
  let before: AppState;
  let unreadable: number;
  try {
    ({ state: before, unreadable } = await deps.loadState());
  } catch (e) {
    if (e instanceof NotSavedError) return { kind: 'notSaved' };
    throw e;
  }
  if (unreadable > 0 && rows.some((r) => r.keep && r.name === 'deleteBand')) return { kind: 'unreadable', message: `${ASK_COPY.unreadableBand} ${ASK_COPY.skipBandRow}` };
  const ctx = { now: deps.now(), makeId: deps.makeId };
  const { changedSince } = applyProposal(before, rows, ctx, review.base);
  const changed = new Set([...changedSince.songs, ...changedSince.albums, ...changedSince.bands]);
  const left = changed.size === 0 ? rows : rows.map((r) => (r.keep && touches(r.input, changed) ? { ...r, keep: false } : r));
  const skipped = rows.filter((r) => r.keep).length - left.filter((r) => r.keep).length;
  const result = applyProposal(before, left, ctx);
  if (result.applied.length === 0 || result.state === before) return { kind: 'nothing' };
  await deps.commit(before, result.state);
  return { kind: 'applied', applied: result.applied.length, skipped, before, after: result.state, step: askStep(before, result.state) };
}

/** Only the songs, albums and bands that differ, so a step in the history holds just what it changed. */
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
  const bands = differs<Band>(before.bands ?? [], after.bands ?? before.bands ?? []);
  return { before: { songs: songs.from, albums: albums.from, bands: bands.from }, after: { songs: songs.to, albums: albums.to, bands: bands.to } };
}

/**
 * The state with a step undone (`direction` 'undo') or done again ('redo'): each item the step touched goes back
 * to its other version. An item that changed since the step ran (its updatedAt is not the step's) is left alone,
 * so Undo never writes over words typed later. A song left on a band that this takes away gets its players.
 */
export function stepOnto(current: AppState, step: AskStep, direction: 'undo' | 'redo', now = Date.now()): AppState {
  const [from, to] = direction === 'undo' ? [step.after, step.before] : [step.before, step.after];
  const albums = swap(current.albums, from.albums, to.albums);
  // A band that was edited since stays, so the songs the step would take off it stay on it.
  const held = editedRemovals(current.bands ?? [], from.bands ?? [], to.bands ?? []);
  const after = new Map(to.songs.map((s) => [s.id, s]));
  const unlinks = new Set(from.songs.filter((s) => s.bandId && held.has(s.bandId) && after.get(s.id)?.bandId !== s.bandId).map((s) => s.id));
  const allowed = (list: Song[]) => list.filter((s) => !unlinks.has(s.id));
  const songs = swap(current.songs, allowed(from.songs), allowed(to.songs));
  if (!current.bands) return { songs, albums };
  const bands = swap(current.bands, from.bands ?? [], to.bands ?? []);
  const kept = new Set(bands.map((b) => b.id));
  // Each removed band is deleted by the catalog action, which copies its players into the songs still on it.
  let left: AppState = { songs, albums, bands: current.bands };
  for (const gone of current.bands.filter((b) => !kept.has(b.id))) {
    const out = tryRunAction(left, 'deleteBand', { bandId: gone.id }, { now });
    if (out.ok) left = out.state;
  }
  return { songs: left.songs, albums, bands };
}

/** Bands the move would remove but leaves, because they changed since the step. */
function editedRemovals(current: Band[], from: Band[], to: Band[]): Set<string> {
  const now = new Map(current.map((b) => [b.id, b.updatedAt]));
  const stays = new Set(to.map((b) => b.id));
  return new Set(from.filter((b) => !stays.has(b.id) && now.has(b.id) && now.get(b.id) !== b.updatedAt).map((b) => b.id));
}

/**
 * `stepOnto`, or null when it must not run: it removes a band while a song cannot be read, and that song could not
 * get the band's players.
 */
export function moveStep({ state, unreadable }: LoadedLibrary, step: AskStep, direction: 'undo' | 'redo', now = Date.now()): AppState | null {
  const after = stepOnto(state, step, direction, now);
  const kept = new Set(after.bands?.map((b) => b.id));
  return unreadable > 0 && state.bands?.some((b) => !kept.has(b.id)) ? null : after;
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
