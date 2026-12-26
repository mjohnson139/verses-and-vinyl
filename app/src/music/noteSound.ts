import { scaleNotes } from '@verses-and-vinyl/domain';
import { wavBytes } from './wav';

/**
 * A soft piano sound made on the device (#256): no audio file in the app, nothing over the network. Pure and
 * deterministic, so each sound is made once and then kept as a file (notePlayer.ts).
 */
export const NOTE_RATE = 22050;
/** Seconds from one note of a scale to the next. */
export const SCALE_STEP = 0.28;
const NOTE_SECONDS = 1.8;
const LAST_SECONDS = 1.6;

/** A piano's overtones: how loud each one is, against the first. */
const PARTIALS = [1, 0.45, 0.28, 0.14, 0.07, 0.04];
/** A real string's overtones are a little sharp. */
const STIFFNESS = 0.0004;

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Adds one struck note to `mix`, from sample `start`. */
function strike(mix: Float32Array, midi: number, start: number, seconds: number): void {
  const n = Math.min(mix.length - start, Math.floor(seconds * NOTE_RATE));
  const attack = Math.floor(0.004 * NOTE_RATE);
  const release = Math.floor(0.06 * NOTE_RATE);
  // Low strings ring longer than high ones, and each overtone fades sooner than the one below it.
  const decay = 1.9 * 2 ** ((midi - 60) / 24);
  PARTIALS.forEach((gain, k) => {
    const h = k + 1;
    const freq = h * hz(midi) * Math.sqrt(1 + STIFFNESS * h * h);
    if (freq > NOTE_RATE * 0.45) return;
    // A sine that fades, one sample from the two before it: far less work than Math.sin on the phone's JS engine.
    const w = (2 * Math.PI * freq) / NOTE_RATE;
    const r = Math.exp((-decay * (1 + 0.55 * k)) / NOTE_RATE);
    const a = 2 * r * Math.cos(w);
    const b = r * r;
    let y1 = 0;
    let y2 = (-gain * Math.sin(w)) / r;
    for (let i = 0; i < n; i++) {
      const env = i < attack ? i / attack : i >= n - release ? (n - 1 - i) / release : 1;
      mix[start + i]! += y1 * env;
      const y = a * y1 - b * y2;
      y2 = y1;
      y1 = y;
    }
  });
}

/** One piano note as a WAV. */
export function noteWav(midi: number): Uint8Array {
  const mix = new Float32Array(Math.ceil(NOTE_SECONDS * NOTE_RATE));
  strike(mix, midi, 0, NOTE_SECONDS);
  // Below full level, so notes that ring together do not distort.
  return wavBytes(mix, NOTE_RATE, 0.5);
}

/** The scale of a key, going up to the key note above, as one WAV. Null when there is no such key. */
export function scaleWav(key: string): Uint8Array | null {
  const notes = scaleNotes(key);
  if (!notes) return null;
  const last = notes.length - 1;
  const mix = new Float32Array(Math.ceil((last * SCALE_STEP + LAST_SECONDS) * NOTE_RATE));
  notes.forEach(({ midi }, i) => strike(mix, midi, Math.round(i * SCALE_STEP * NOTE_RATE), i === last ? LAST_SECONDS : SCALE_STEP * 1.6));
  return wavBytes(mix, NOTE_RATE, 0.6);
}
