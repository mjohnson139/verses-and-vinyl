/** Plays the notes on the Sound tab and the scale of a key (#256). */
export interface NotePlayer {
  /** Gets these notes ready and lets the others go. */
  prepare(midis: readonly number[]): void;
  /** Plays a note from its start. Other notes ring on. */
  note(midi: number): void;
  /** Plays the scale of a key; one that is playing stops. */
  scale(key: string): void;
  stopScale(): void;
  /** Stops every sound and frees the players. */
  release(): void;
}
