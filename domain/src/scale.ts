/** The notes of a key's scale (#256): names spelled for the key, and MIDI numbers for the sound. */
import { NOTES, parseKey } from './details';

export interface ScaleNote {
  /** As a musician writes it in this key: 'F#' in G major, 'Bb' in F major. */
  name: string;
  /** MIDI number: 60 is middle C. */
  midi: number;
}

const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const STEPS = { major: [0, 2, 4, 5, 7, 9, 11, 12], minor: [0, 2, 3, 5, 7, 8, 10, 12] } as const;

/**
 * The 8 notes from the key note up to the key note above; natural minor for a minor key. The lowest is between
 * G below middle C and the F# above it, where most people can sing it. Null when the key is not one of the 24.
 */
export function scaleNotes(key: string | undefined): ScaleNote[] | null {
  const parsed = parseKey(key);
  if (!parsed) return null;
  const pitch = NOTES.indexOf(parsed.tonic);
  const tonic = pitch < 7 ? 60 + pitch : 48 + pitch;
  const first = LETTERS.indexOf(parsed.tonic[0]!);
  return STEPS[parsed.mode].map((step, i) => {
    // Each step takes the next letter, so no letter is used twice; the sharp or flat makes up the difference.
    const letter = (first + i) % 7;
    const midi = tonic + step;
    const off = ((((midi - NATURAL[letter]!) % 12) + 18) % 12) - 6;
    return { name: LETTERS[letter]! + (off > 0 ? '#'.repeat(off) : 'b'.repeat(-off)), midi };
  });
}
