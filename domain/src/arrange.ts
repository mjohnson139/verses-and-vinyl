/**
 * Arrange and Make Unique. Ported from prototype/index.html: `moveOcc`,
 * `deleteOcc` and `makeUnique`.
 *
 * An occurrence is one place a section is played. Linked repeats are several
 * occurrences of one section, so an edit in any of them shows in all.
 */
import { cleanSectionChart } from './chart';
import { newId } from './ids';
import { occurrenceCount } from './song';
import type { ID, IdFactory, Section, Song } from './types';

/** Moves an occurrence one place up (-1) or down (+1). At either end the song is unchanged. */
export function moveOccurrence(song: Song, occurrenceId: ID, delta: -1 | 1): Song {
  const arr = song.arrangement.slice();
  const i = arr.findIndex((o) => o.id === occurrenceId);
  const j = i + delta;
  const a = arr[i];
  const b = arr[j];
  if (i < 0 || !a || !b) return song;
  arr[i] = b;
  arr[j] = a;
  return { ...song, arrangement: arr };
}

export interface DeleteResult {
  song: Song;
  /** The section the deleted occurrence played, or null if it was missing (corrupt data). */
  section: Section | null;
  /** How many other occurrences still play it: above 0 means linked copies keep the content. */
  othersLeft: number;
  /** The occurrence to focus next in the arrange list, or null when none are left. */
  focusId: ID | null;
}

/**
 * Deletes one occurrence from the arrangement. The section's content stays
 * in `sections`, so linked copies keep it and Undo can bring it back. The
 * prototype's toasts: "Removed one Chorus. The other copies stay." or
 * "Deleted Bridge". An occurrence whose section is missing can still be
 * deleted, so bad data never leaves a part that can't be removed.
 */
export function deleteOccurrence(song: Song, occurrenceId: ID): DeleteResult | null {
  const idx = song.arrangement.findIndex((o) => o.id === occurrenceId);
  const occ = song.arrangement[idx];
  if (!occ) return null;
  const rest = song.arrangement.filter((o) => o.id !== occurrenceId);
  return {
    song: { ...song, arrangement: rest },
    section: song.sections[occ.sectionId] ?? null,
    othersLeft: occurrenceCount(song, occ.sectionId) - 1,
    focusId: rest.length ? (rest[Math.min(idx, rest.length - 1)]?.id ?? null) : null,
  };
}

/**
 * Make Unique: this occurrence gets its own copy of the section, so edits
 * here stay here. The copy has new line and chord ids; the occurrence keeps
 * its id. It is named "<name> (variation)" when a later occurrence still
 * plays the original, otherwise "Last <name>". A section played only once is
 * already unique, and the song is returned unchanged.
 */
export function makeUnique(song: Song, occurrenceId: ID, makeId: IdFactory = newId): { song: Song; sectionId: ID } | null {
  const idx = song.arrangement.findIndex((o) => o.id === occurrenceId);
  const occ = song.arrangement[idx];
  const sec = occ && song.sections[occ.sectionId];
  if (!occ || !sec) return null;
  if (occurrenceCount(song, sec.id) < 2) return { song, sectionId: sec.id };
  const later = song.arrangement.slice(idx + 1).some((o) => o.sectionId === sec.id);
  const copy: Section = {
    id: makeId(),
    kind: sec.kind,
    name: later ? `${sec.name} (variation)` : `Last ${sec.name}`,
    lines: sec.lines.map((l) => ({
      id: makeId(),
      text: l.text,
      chords: l.chords.map((c) => ({ id: makeId(), symbol: c.symbol, offset: c.offset })),
    })),
    ...cleanSectionChart({ ...sec }),
  };
  return {
    song: {
      ...song,
      sections: { ...song.sections, [copy.id]: copy },
      arrangement: song.arrangement.map((o) => (o.id === occurrenceId ? { ...o, sectionId: copy.id } : o)),
    },
    sectionId: copy.id,
  };
}
