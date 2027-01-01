/** Names of chords after a transpose: with a capo, the sheet shows the chord that sounds under the shape. */
import { NOTES } from './details';

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_KEYS = new Set(['F major', 'Bb major', 'Eb major', 'Ab major', 'D minor', 'G minor', 'C minor', 'F minor', 'Bb minor', 'Eb minor']);

/** 'Bb' -> 10; null when it is not a note name. Takes # and b, and the signs ♯ and ♭. */
export function pitchClass(note: string): number | null {
  const m = /^([A-G])([#b♯♭]?)$/.exec(note);
  if (!m) return null;
  const shift = m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0;
  return (LETTER[m[1] as string]! + shift + 12) % 12;
}

const up = (pc: number, semitones: number) => (((pc + semitones) % 12) + 12) % 12;

/** Keys with few sharps: a chord from outside the key is more often Bb or Eb than A# or D#, so the app's usual names fit. */
const MIXED_KEYS = new Set(['C major', 'G major', 'D major', 'A minor']);

/**
 * 'D/F#' up 3 -> 'F/A'. The root and the bass move; the rest of the symbol stays. `soundingKey` picks flats or
 * sharps; with no key, the app's usual note names are used. A symbol with no note name comes back unchanged.
 */
export function transposeChord(symbol: string, semitones: number, soundingKey = ''): string {
  if (!semitones) return symbol;
  const mixed = !soundingKey || MIXED_KEYS.has(soundingKey);
  const names = mixed ? NOTES : FLAT_KEYS.has(soundingKey) ? FLAT_NAMES : SHARP_NAMES;
  const at = (note: string) => up(pitchClass(note)!, semitones);
  let root = '';
  return symbol
    .replace(/^[A-G][#b♯♭]?/, (note) => (root = names[at(note)]!))
    .replace(/\/([A-G][#b♯♭]?)$/, (all, note: string) => {
      if (!root) return all;
      // The third of a major chord on a natural root is a sharp: E/G#, not E/Ab.
      const third = mixed && root.length === 1 && at(note) === up(pitchClass(root)!, 4);
      return `/${(third ? SHARP_NAMES : names)[at(note)]}`;
    });
}
