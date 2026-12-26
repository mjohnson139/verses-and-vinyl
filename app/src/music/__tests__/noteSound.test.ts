import { KEYS, scaleNotes } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { NOTE_RATE, SCALE_STEP, hz, noteWav, scaleWav } from '../noteSound';

const samples = (wav: Uint8Array) => {
  const v = new DataView(wav.buffer);
  return Float32Array.from({ length: (wav.length - 44) / 2 }, (_, i) => v.getInt16(44 + i * 2, true) / 32767);
};
/** How much of one frequency is in the samples (Goertzel). */
function power(s: Float32Array, from: number, count: number, freq: number): number {
  const c = 2 * Math.cos((2 * Math.PI * freq) / NOTE_RATE);
  let a = 0;
  let b = 0;
  for (let i = 0; i < count; i++) {
    // A Hann window, so a loud neighbour does not leak in.
    const x = s[from + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count)) + c * a - b;
    b = a;
    a = x;
  }
  return a * a + b * b - c * a * b;
}
const strongest = (s: Float32Array, from: number, count: number) => {
  const midis = Array.from({ length: 60 }, (_, i) => 36 + i);
  return midis.reduce((best, m) => (power(s, from, count, hz(m)) > power(s, from, count, hz(best)) ? m : best), 36);
};

describe('noteWav', () => {
  it('R2: every note the pad can play has its own pitch', () => {
    // The lowest key note one octave down, to the highest scale one octave up.
    for (let midi = 43; midi <= 90; midi++) expect(strongest(samples(noteWav(midi)), 400, 12000), `note ${midi}`).toBe(midi);
  });

  it('starts at once, fades, and ends in silence', () => {
    const s = samples(noteWav(60));
    const peak = (from: number, to: number) => s.slice(from, to).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(peak(0, NOTE_RATE * 0.02)).toBeGreaterThan(0.3);
    expect(peak(NOTE_RATE, NOTE_RATE * 1.2)).toBeLessThan(0.15);
    expect(Math.abs(s[s.length - 1]!)).toBeLessThan(0.001);
    expect(Math.max(...s.map(Math.abs))).toBeLessThanOrEqual(0.51);
  });
});

describe('scaleWav', () => {
  it('R2: each step of all 24 scales has the right pitch', () => {
    for (const key of KEYS) {
      const s = samples(scaleWav(key)!);
      const step = SCALE_STEP * NOTE_RATE;
      // The second half of each step: the note before it has gone by then.
      const heard = scaleNotes(key)!.map((_, i) => strongest(s, Math.round((i + 0.45) * step), Math.round(step * 0.55)));
      expect(heard, key).toEqual(scaleNotes(key)!.map((n) => n.midi));
    }
  });

  it('gives null for no key', () => expect(scaleWav('')).toBeNull());
});
