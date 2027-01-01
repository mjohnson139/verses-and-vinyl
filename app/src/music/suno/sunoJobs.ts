import type { DemoSound, SunoRequest } from '@verses-and-vinyl/domain';
import { SUNO_MODEL } from '../../helper/settings';
import type { DemoStore } from '../demoStore';
import { SunoError } from './sunoClient';
import { sunoMessage } from './sunoSongs';

/** One paid Suno request of one song. It is on disk before it is sent, and until its takes are listed (#242). */
export interface SunoJob {
  /** Suno's idempotency key. The same key gives the first result again, with no second charge. */
  key: string;
  at: number;
  request: SunoRequest;
  sound: DemoSound;
}

/** 'sending' now, or 'unknown': sent before, and the app does not know the result. */
export type JobState = 'sending' | 'unknown' | null;

/** Suno remembers a key for 24 hours. Stop an hour early: after that, the same key could charge again. */
export const KEY_MS = 23 * 3600_000;

export const JOB_MESSAGES = {
  unknown: 'The app lost the connection, so it does not know if Suno made your song. Tap Check again. Suno does not charge you twice.',
  notSaved: 'The takes could not be saved on this device. Make some space, then tap Check again. Suno does not charge you twice.',
  notSent: 'The app could not save the request on this device, so it sent nothing. Make some space, then try again.',
  old: 'This request is too old to check. If Suno made the song, it is in your Suno library.',
};

export interface SunoJobs {
  state(songId: string): JobState;
  subscribe(listener: () => void): () => void;
  /** Sends one new request. Does nothing while the song has another one. Gives a message, or null when it went well. */
  start(songId: string, request: SunoRequest, sound: DemoSound): Promise<string | null>;
  /** Sends the same request again, with the same key. */
  check(songId: string): Promise<string | null>;
  /** The songwriter does not want to wait for the result. */
  forget(songId: string): void;
}

/** Lives outside the screens, so a request goes on, and is never sent twice, when the songwriter leaves the song. */
export function createSunoJobs(deps: {
  store: Pick<DemoStore, 'list' | 'saveTake' | 'readJob' | 'writeJob'>;
  create: (request: SunoRequest, key: string) => Promise<string[]>;
  now: () => number;
  newId: () => string;
}): SunoJobs {
  const { store, create, now, newId } = deps;
  const sending = new Set<string>();
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((l) => l());

  function load(songId: string): SunoJob | null {
    try {
      const j = JSON.parse(store.readJob(songId) ?? 'null') as SunoJob | null;
      return j && typeof j.key === 'string' && typeof j.at === 'number' && j.request ? j : null;
    } catch {
      return null;
    }
  }
  const clear = (songId: string) => {
    try {
      store.writeJob(songId, null);
    } catch {
      // It stays, and can be checked or forgotten.
    }
  };

  async function send(songId: string, job: SunoJob, first: boolean): Promise<string | null> {
    sending.add(songId);
    changed();
    try {
      let ids: string[];
      try {
        ids = await create(job.request, job.key);
      } catch (e) {
        if (!(e instanceof SunoError)) return JOB_MESSAGES.unknown;
        // On the first send, a clear "no" means that nothing was made. Later, it says nothing about the first send.
        if (first && !e.unknown) {
          clear(songId);
          return sunoMessage(e);
        }
        return e.unknown ? JOB_MESSAGES.unknown : sunoMessage(e);
      }
      try {
        const have = new Set(store.list(songId).map((d) => d.id));
        ids.forEach((id, i) => {
          if (!have.has(id)) store.saveTake(songId, { id, at: job.at, model: SUNO_MODEL, sound: job.sound, suno: { clipId: id, take: i + 1, status: 'making' } });
        });
      } catch {
        return JOB_MESSAGES.notSaved;
      }
      clear(songId);
      return null;
    } finally {
      sending.delete(songId);
      changed();
    }
  }

  return {
    state: (songId) => (sending.has(songId) ? 'sending' : load(songId) ? 'unknown' : null),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async start(songId, request, sound) {
      if (sending.has(songId) || load(songId)) return null;
      const job: SunoJob = { key: newId(), at: now(), request, sound };
      try {
        store.writeJob(songId, JSON.stringify(job));
      } catch {
        clear(songId);
        return JOB_MESSAGES.notSent;
      }
      return send(songId, job, true);
    },
    async check(songId) {
      const job = load(songId);
      if (!job || sending.has(songId)) return null;
      if (now() - job.at > KEY_MS) {
        clear(songId);
        changed();
        return JOB_MESSAGES.old;
      }
      return send(songId, job, false);
    },
    forget(songId) {
      if (sending.has(songId)) return;
      clear(songId);
      changed();
    },
  };
}
