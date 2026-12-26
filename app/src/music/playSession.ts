import { createTuneRecorder, keepTune, lastTune, playTune } from './tune';
import type { Tune, TuneRecorder } from './tune';

export interface PlayState {
  mode: 'ready' | 'recording' | 'playing';
  /** The song's last tune, or null. */
  tune: Tune | null;
  /** Notes in the recording so far. */
  count: number;
  /** The notes that sound as down, by a finger or by the tune. */
  down: ReadonlySet<number>;
}

/** What the play screen does (#256): sounds each key, records a tune, and plays it back. No React. */
export interface PlaySession {
  press(midi: number): void;
  lift(midi: number): void;
  /** Starts a new tune. The old one stays until the new one has a note and is stopped. */
  record(): void;
  play(): void;
  /** Ends the recording and keeps it, or stops the tune that plays. */
  stop(): void;
}

export const firstPlayState = (songId: string): PlayState => ({ mode: 'ready', tune: lastTune(songId), count: 0, down: new Set() });

export function createPlaySession(songId: string, sound: (midi: number) => void, changed: (state: PlayState) => void, now: () => number = Date.now): PlaySession {
  let state = firstPlayState(songId);
  let recorder: TuneRecorder | null = null;
  let stopTune: (() => void) | null = null;
  // A finger and the tune can hold the same note, so count them.
  const holds = new Map<number, number>();
  const set = (next: Partial<PlayState>) => {
    state = { ...state, ...next };
    changed(state);
  };
  const hold = (midi: number, by: 1 | -1) => {
    const n = (holds.get(midi) ?? 0) + by;
    if (n > 0) holds.set(midi, n);
    else holds.delete(midi);
    return new Set(holds.keys());
  };
  const stop = () => {
    if (recorder) {
      const tune = recorder.finish(now());
      recorder = null;
      if (tune.length) keepTune(songId, tune);
      set({ mode: 'ready', count: 0, tune: lastTune(songId) });
    } else if (stopTune) {
      const end = stopTune;
      stopTune = null;
      end();
      set({ mode: 'ready' });
    }
  };
  return {
    press(midi) {
      sound(midi);
      const kept = recorder?.press(midi, now()) ?? false;
      set({ down: hold(midi, 1), count: state.count + (kept ? 1 : 0) });
    },
    lift(midi) {
      recorder?.lift(midi, now());
      set({ down: hold(midi, -1) });
    },
    record() {
      stop();
      recorder = createTuneRecorder();
      set({ mode: 'recording', count: 0 });
    },
    play() {
      stop();
      if (!state.tune) return;
      set({ mode: 'playing' });
      stopTune = playTune(state.tune, {
        press(midi) {
          sound(midi);
          set({ down: hold(midi, 1) });
        },
        lift: (midi) => set({ down: hold(midi, -1) }),
        done() {
          stopTune = null;
          set({ mode: 'ready' });
        },
      });
    },
    stop,
  };
}
