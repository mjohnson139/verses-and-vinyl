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

/** The notes to play in a key: the scale, and the notes outside it, each between two scale notes. */
export interface Keyboard {
  scale: ScaleNote[];
  /** `after`: the index in `scale` of the note just below. */
  between: (ScaleNote & { after: number })[];
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/**
 * One octave of a key, laid out like a piano in C: the scale notes are the big keys, and each whole step has the
 * note outside the key in its middle. So a song in any key is as easy to play as one in C.
 */
export function keyboardNotes(key: string | undefined): Keyboard | null {
  const scale = scaleNotes(key);
  if (!scale) return null;
  const names = scale.some((n) => n.name.includes('b')) ? FLATS : SHARPS;
  const between = scale.slice(0, -1).flatMap((n, after) => (scale[after + 1]!.midi - n.midi === 2 ? [{ name: names[(n.midi + 1) % 12]!, midi: n.midi + 1, after }] : []));
  return { scale, between };
}
