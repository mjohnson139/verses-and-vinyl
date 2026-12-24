/**
 * The song model from docs/concept-v0.3.md ("Data model"). Structure is data,
 * not formatted text: sections are shared by reference, the arrangement is the
 * play order, and chords are anchored to character offsets in a line.
 */

export type ID = string;

/** Makes a fresh random id. Injected everywhere ids are made, so tests are deterministic. */
export type IdFactory = () => ID;

export type SectionKind = 'verse' | 'chorus' | 'bridge' | 'intro' | 'outro' | 'custom';

export interface Song {
  id: ID;
  title: string;
  /** Content, shared by linked repeats. */
  sections: Record<ID, Section>;
  /** Play order; repeats point at the same section. */
  arrangement: SectionOccurrence[];
  /** Parked for version 1: free-text sound description. Kept so prototype data imports cleanly. */
  sound?: string;
  /** e.g. 'G major', or ''. */
  key?: string;
  bpm?: number | null;
  /** Parked for version 1. */
  instrumental?: boolean;
  /**
   * This song's own players (epic #211), used when the song has no band. Each has an instrument prompt such as
   * "fingerpicked nylon guitar" (owner, 2026-12-14: "Instruments are just prompts"). Replaces the old
   * `instruments` list: an old file loads with one player for each instrument. Optional, so older songs load.
   */
  players?: Player[];
  /** The saved band this song uses (`domain/src/bands.ts`). Its players take the place of `players`. */
  bandId?: ID;
  /** Parked for version 1: artist profile. */
  profileId?: ID | null;
  /** ms since epoch, for sync. Stamped by the caller, never by an edit function. */
  updatedAt: number;
  schemaVersion: number;
}

/** One member of a band, or of a song's own players (epic #211). */
export interface Player {
  /** A label for the songwriter, such as "Nava". Never in a prompt. */
  name?: string;
  /** A short prompt, such as "fingerpicked nylon guitar". */
  instrument: string;
  /** How the player plays, a short prompt such as "warm, a little behind the beat". */
  qualities?: string;
}

export interface Section {
  id: ID;
  kind: SectionKind;
  name: string;
  lines: LyricLine[];
}

export interface SectionOccurrence {
  id: ID;
  sectionId: ID;
}

export interface LyricLine {
  id: ID;
  text: string;
  chords: ChordAnchor[];
}

/** `offset` is a UTF-16 offset into the line's text, at a character boundary, 0..text.length. */
export interface ChordAnchor {
  id: ID;
  symbol: string;
  offset: number;
}

export type SongSnapshot = Omit<Song, 'id' | 'updatedAt'>;

export interface Version {
  id: ID;
  at: number;
  /** 'device' = a copy kept from another device's edit. */
  by: 'you' | 'device';
  /** e.g. 'Your edits', 'From another device', a saved name. */
  msg: string;
  snapshot: SongSnapshot;
}
