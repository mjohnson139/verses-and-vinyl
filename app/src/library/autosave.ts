/**
 * When to save: the rule behind the editor's autosave, with no React and no
 * timers of its own (both injected), so it is tested in node. Ported from the
 * prototype's `queueSave`, `flush`, `flushAll` and `removeStored`.
 *
 * - `queue(song)` holds the newest copy and saves it `delayMs` after the last
 *   change (a debounce per song).
 * - `flush(id)` / `flushAll()` save now: on leaving the editor and when the
 *   app goes to the background.
 * - One save per song at a time; a change made during a save is saved right
 *   after it, so the newest copy always lands last.
 * - A failed save keeps the copy and tries again after `retryMs`.
 * - `discard(id)` forgets a song's unsaved copy (a blank song left behind, or
 *   a delete), so a pending save can't bring it back.
 */
import type { ID, Song } from '@verses-and-vinyl/domain';

export type SaveStatus = 'saved' | 'saving' | 'error';

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface AutosaveOptions {
  save: (song: Song) => Promise<void>;
  timers?: Timers;
  delayMs?: number;
  retryMs?: number;
  onStatus?: (status: SaveStatus) => void;
}

export interface Autosave {
  queue(song: Song): void;
  flush(id: ID): Promise<void>;
  flushAll(): Promise<void>;
  /**
   * Forgets the song's unsaved copy. Resolves once any save already running
   * has finished, with whether this autosave ever wrote the song (so the
   * caller knows whether there is a file to delete).
   */
  discard(id: ID): Promise<boolean>;
  /** The newest copy not yet written (a save is waiting or failed), if any. */
  latest(id: ID): Song | undefined;
  status(): SaveStatus;
  /** True while any copy is waiting, saving or failed: not everything is on disk. */
  hasUnsaved(): boolean;
}

export const SAVE_DELAY_MS = 700;
export const RETRY_MS = 3000;

const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export function createAutosave(options: AutosaveOptions): Autosave {
  const { save, timers = realTimers, delayMs = SAVE_DELAY_MS, retryMs = RETRY_MS, onStatus } = options;
  const pending = new Map<ID, Song>();
  const timer = new Map<ID, unknown>();
  const running = new Map<ID, Promise<void>>();
  const saved = new Set<ID>();
  const failed = new Set<ID>();
  let current: SaveStatus = 'saved';

  function setStatus(next: SaveStatus) {
    if (next === current) return;
    current = next;
    onStatus?.(next);
  }
  function settle() {
    if (failed.size) setStatus('error');
    else if (pending.size === 0 && running.size === 0) setStatus('saved');
  }
  function cancelTimer(id: ID) {
    if (timer.has(id)) timers.clear(timer.get(id));
    timer.delete(id);
  }
  function schedule(id: ID, ms: number) {
    cancelTimer(id);
    timer.set(
      id,
      timers.set(() => {
        timer.delete(id);
        void flush(id);
      }, ms),
    );
  }

  async function run(id: ID): Promise<void> {
    // Save until no newer copy is waiting; each loop takes the newest copy.
    for (let song = pending.get(id); song; song = pending.get(id)) {
      try {
        await save(song);
        saved.add(id);
        if (pending.get(id) === song) pending.delete(id);
        failed.delete(id);
      } catch {
        failed.add(id);
        if (pending.get(id) === song) schedule(id, retryMs);
        break;
      }
    }
  }

  function flush(id: ID): Promise<void> {
    cancelTimer(id);
    const busy = running.get(id);
    // A save is running: it picks up the newest copy when it finishes.
    if (busy) return busy;
    if (!pending.has(id)) return Promise.resolve();
    setStatus('saving');
    const p = run(id).finally(() => {
      running.delete(id);
      settle();
    });
    running.set(id, p);
    return p;
  }

  return {
    queue(song) {
      pending.set(song.id, song);
      setStatus('saving');
      schedule(song.id, delayMs);
    },
    flush,
    async flushAll() {
      const ids = new Set([...pending.keys(), ...running.keys()]);
      await Promise.all([...ids].map(flush));
    },
    async discard(id) {
      cancelTimer(id);
      pending.delete(id);
      failed.delete(id);
      settle();
      await running.get(id);
      return saved.has(id);
    },
    latest: (id) => pending.get(id),
    status: () => current,
    hasUnsaved() {
      return pending.size > 0 || running.size > 0;
    },
  };
}
