/**
 * A tune played on the play screen (#256): notes with a pitch, a start and a length, the shape that epic #246 plans
 * for a melody of the form `notes`. For now a tune is only in memory, until the app closes.
 */
export interface TuneNote {
  midi: number;
  /** Milliseconds from the first note. */
  start: number;
  /** Milliseconds the key was down. */
  length: number;
}
export type Tune = readonly TuneNote[];

/** After this many notes the recording takes no more: about 20 minutes of playing. */
export const TUNE_MAX = 4000;
/** A key tapped very quickly still counts as this long. */
const SHORTEST = 60;

export interface TuneRecorder {
  /** False when the tune is full and the note was not kept. */
  press(midi: number, at: number): boolean;
  lift(midi: number, at: number): void;
  /** The tune so far; a key that is still down ends at `at`. */
  finish(at: number): Tune;
}

/** Time starts at the first note, so the wait before it is not in the tune. */
export function createTuneRecorder(): TuneRecorder {
  const notes: TuneNote[] = [];
  const down = new Map<number, TuneNote>();
  let zero: number | null = null;
  const lift = (midi: number, at: number) => {
    const note = down.get(midi);
    if (!note || zero === null) return;
    down.delete(midi);
    note.length = Math.max(SHORTEST, Math.round(at - zero - note.start));
  };
  return {
    press(midi, at) {
      if (notes.length >= TUNE_MAX) return false;
      zero ??= at;
      lift(midi, at);
      const note = { midi, start: Math.round(at - zero), length: SHORTEST };
      notes.push(note);
      down.set(midi, note);
      return true;
    },
    lift,
    finish(at) {
      [...down.keys()].forEach((midi) => lift(midi, at));
      return notes.map((n) => ({ ...n }));
    },
  };
}

/** Milliseconds from the first note to the end of the last one. */
export const tuneLength = (tune: Tune): number => tune.reduce((end, n) => Math.max(end, n.start + n.length), 0);

/** Plays a tune: `press` and `lift` for each note at its time, then `done`. Returns a stop that lifts what is down. */
export function playTune(tune: Tune, on: { press(midi: number): void; lift(midi: number): void; done(): void }): () => void {
  const steps = tune
    .flatMap((n) => [
      { at: n.start, midi: n.midi, down: true },
      { at: n.start + n.length, midi: n.midi, down: false },
    ])
    // A key that comes up and goes down at the same moment comes up first.
    .sort((a, b) => a.at - b.at || Number(a.down) - Number(b.down));
  const down = new Set<number>();
  const began = Date.now();
  let i = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // One timer at a time, each set from the start of the tune, so small delays never add up.
  const next = () => {
    while (i < steps.length && steps[i]!.at <= Date.now() - began) {
      const s = steps[i++]!;
      if (s.down) {
        down.add(s.midi);
        on.press(s.midi);
      } else if (down.delete(s.midi)) on.lift(s.midi);
    }
    if (i < steps.length) timer = setTimeout(next, Math.max(0, steps[i]!.at - (Date.now() - began)));
    else on.done();
  };
  timer = setTimeout(next, 0);
  return () => {
    clearTimeout(timer);
    down.forEach((midi) => on.lift(midi));
    down.clear();
  };
}

const kept = new Map<string, Tune>();
/** The last tune of each song, until the app closes. */
export const lastTune = (songId: string): Tune | null => kept.get(songId) ?? null;
export const keepTune = (songId: string, tune: Tune): void => void kept.set(songId, tune);
