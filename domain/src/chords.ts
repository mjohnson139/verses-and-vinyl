// The chords the picker offers for a song's key (prototype: keyChords).

/** The twelve note names the picker spells keys with. */
export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/** What the picker offers when the song has no key, or one it can't read. */
export const COMMON_CHORDS: readonly string[] = [
  'G', 'Am', 'Bm', 'C', 'D', 'Em', 'Cadd9', 'Dsus4', 'Em7', 'G/B', 'D/F#', 'Am7',
];

/**
 * Twelve chords for a key written "<note> major" or "<note> minor" (e.g. "G major", "F# minor"),
 * with the note one of NOTE_NAMES. Any other key, '' included, gives COMMON_CHORDS.
 */
export function keyChords(key: string | null | undefined): readonly string[] {
  const m = /^(\S+) (major|minor)$/.exec(key ?? '');
  const i = m ? (NOTE_NAMES as readonly string[]).indexOf(m[1]!) : -1;
  if (!m || i < 0) return COMMON_CHORDS;
  const n = (k: number) => NOTE_NAMES[(i + k) % 12]!;
  return m[2] === 'major'
    ? [n(0), n(2) + 'm', n(4) + 'm', n(5), n(7), n(9) + 'm', n(0) + 'add9', n(7) + 'sus4', n(9) + 'm7', n(2) + 'm7', n(5) + 'maj7', n(7) + '7']
    : [n(0) + 'm', n(2) + 'dim', n(3), n(5) + 'm', n(7) + 'm', n(8), n(10), n(0) + 'm7', n(5) + 'm7', n(8) + 'maj7', n(7), n(10) + 'sus4'];
}
