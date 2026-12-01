// The chords the picker offers for a song's key (prototype: keyChords).
import { NOTES, parseKey } from './details';

/** What the picker offers when the song has no key, or one it can't read. */
export const COMMON_CHORDS: readonly string[] = [
  'G', 'Am', 'Bm', 'C', 'D', 'Em', 'Cadd9', 'Dsus4', 'Em7', 'G/B', 'D/F#', 'Am7',
];

/** Twelve chords for one of the 24 KEYS ("G major", "F# minor"); '' or any other key gives COMMON_CHORDS. */
export function keyChords(key: string | null | undefined): readonly string[] {
  const k = parseKey(key ?? undefined);
  if (!k) return COMMON_CHORDS;
  const i = NOTES.indexOf(k.tonic);
  const n = (step: number) => NOTES[(i + step) % 12]!;
  return k.mode === 'major'
    ? [n(0), n(2) + 'm', n(4) + 'm', n(5), n(7), n(9) + 'm', n(0) + 'add9', n(7) + 'sus4', n(9) + 'm7', n(2) + 'm7', n(5) + 'maj7', n(7) + '7']
    : [n(0) + 'm', n(2) + 'dim', n(3), n(5) + 'm', n(7) + 'm', n(8), n(10), n(0) + 'm7', n(5) + 'm7', n(8) + 'maj7', n(7), n(10) + 'sus4'];
}
