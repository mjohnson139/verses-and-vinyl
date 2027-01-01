/**
 * The one path for every change a button or key makes (epic #137, #146): a thin
 * wrapper over the domain's action catalog. The screens call these; the static
 * check `scripts/check-action-path.mjs` fails the build when one does not.
 */
import { newId, runCatalogAction } from '@verses-and-vinyl/domain';
import type { ActionCtx, Album, AppState, Band, Song } from '@verses-and-vinyl/domain';
import type { SongEntry } from './core';

export type ActionResult = { ok: true; state: AppState } | { ok: false; reason: string };

const withDefaults = (ctx?: Partial<ActionCtx>): ActionCtx => ({ now: ctx?.now ?? Date.now(), makeId: ctx?.makeId ?? newId });

export const REJECTED_TEXT = 'That change could not be made.';

const listeners = new Set<(text: string) => void>();
/** The screens show this text in their notice or toast when a change was rejected. Returns the way to stop listening. */
export function onActionRejected(listener: (text: string) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A song an action rebuilt from a stand-in is still a stand-in. */
function keepStandInMarks(before: AppState, after: AppState): void {
  const marked = new Set(before.songs.filter(isStandIn).map((s) => s.id));
  if (marked.size === 0) return;
  for (const song of after.songs) if (marked.has(song.id)) standIns.add(song);
}

function run(state: AppState, name: string, input: unknown, ctx: Partial<ActionCtx> | undefined, tell: boolean): ActionResult {
  const result = runCatalogAction(state, name, input, withDefaults(ctx));
  if (result.ok) keepStandInMarks(state, result.state);
  else {
    if (typeof __DEV__ !== 'undefined' && __DEV__) console.warn(`Action ${name} was rejected: ${result.reason}`);
    // Later, so a listener that sets state never runs inside a render or a state updater.
    if (tell) queueMicrotask(() => listeners.forEach((l) => l(REJECTED_TEXT)));
  }
  return result;
}

/** Validates, then applies. A rejected call changes nothing; the screens never send one, so a rejection is a bug: it is warned about in development and the songwriter sees a short notice. */
export function runAction(state: AppState, name: string, input: unknown, ctx?: Partial<ActionCtx>): ActionResult {
  return run(state, name, input, ctx, true);
}

/** As `runAction`, for a caller that expects a rejection and handles it itself: no notice. */
export function tryRunAction(state: AppState, name: string, input: unknown, ctx?: Partial<ActionCtx>): ActionResult {
  return run(state, name, input, ctx, false);
}

/**
 * The editor works on one song: run a song action on it. `songId` is filled in.
 * The next song, or null when the action was rejected. An unchanged song comes back as the same object.
 */
export function tryRunSongAction(song: Song, name: string, input: object, ctx?: Partial<ActionCtx>): Song | null {
  // The caller expects a rejection here (for example a join with nothing before it), so no notice.
  const result = run({ songs: [song], albums: [] }, name, { ...input, songId: song.id }, ctx, false);
  return result.ok ? (result.state.songs[0] ?? song) : null;
}

/**
 * As `tryRunSongAction`, but a rejected call gives back the same song, and the songwriter sees a notice.
 * `bands`: the saved bands, so `setBand` can check the id it is given.
 */
export function runSongAction(song: Song, name: string, input: object, ctx?: Partial<ActionCtx>, bands?: Band[]): Song {
  const result = run({ songs: [song], albums: [], ...(bands ? { bands } : {}) }, name, { ...input, songId: song.id }, ctx, true);
  return result.ok ? (result.state.songs[0] ?? song) : song;
}

const standIns = new WeakSet<Song>();

/** True for a song made by `libraryState`: it has no lyrics, so `commitState` must never write it. */
export const isStandIn = (song: Song): boolean => standIns.has(song);

/**
 * The state the album actions check ids against, from the library list. Only the id, title and time of each song
 * are real: the rest is empty. Album actions only look songs up by id and never read or change one, so this
 * is enough for them; it must not go to a song action.
 */
export function libraryState(entries: readonly Pick<SongEntry, 'id' | 'title' | 'updatedAt'>[], albums: Album[], bands?: Band[]): AppState {
  const songs = entries.map((e): Song => {
    const song: Song = { id: e.id, title: e.title, sections: {}, arrangement: [], updatedAt: e.updatedAt, schemaVersion: 1 };
    standIns.add(song);
    return song;
  });
  return { songs, albums, ...(bands ? { bands } : {}) };
}

/** What the Band card calls: a band action. Gives back the bands after it, or null when it was rejected. */
export type OnBandAction = (name: string, input: object) => Band[] | null;

/** What the album screens call: an album action, and the toast text when the change can be undone. */
export type OnAlbumAction = (name: string, input: object, undoText?: string) => void;
