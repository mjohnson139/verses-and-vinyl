import { addSection, makeUnique, occurrenceCount, repeatChorus } from '@verses-and-vinyl/domain';
import type { ID, IdFactory, SectionKind, Song } from '@verses-and-vinyl/domain';

export type BarAction = 'verse' | 'chorus' | 'bridge';

export const REPEATED = 'Chorus repeated. It stays linked.';
export const UNIQUE = 'Unique now. Edits here stay here.';
export const NO_SECTIONS = 'No sections yet';

/** Prototype `docHTML`'s empty state, per mode. */
export function noSectionsHint(mode: 'lyrics' | 'chords'): string {
  return mode === 'lyrics' ? 'Add a verse, chorus or bridge with the buttons below.' : 'Switch to Lyrics to add a section.';
}

export interface BarResult {
  song: Song;
  /** Where the caret goes: the first line of a new section. null for a linked repeat (prototype: no focus change). */
  focus: { occurrenceId: ID; lineId: ID } | null;
  /** A toast, or null. */
  message: string | null;
}

/** A bar button (prototype `barHTML`, `addSection`, `repeatChorus`). */
export function fromBar(song: Song, action: BarAction, makeId?: IdFactory): BarResult {
  if (action === 'chorus') {
    const r = repeatChorus(song, makeId);
    if (r.linked) return { song: r.song, focus: null, message: REPEATED };
    return { song: r.song, focus: focusOf(r.song, r.occurrenceId), message: null };
  }
  const r = addSection(song, action, makeId);
  return { song: r.song, focus: { occurrenceId: r.occurrenceId, lineId: r.lineId }, message: null };
}

function focusOf(song: Song, occurrenceId: ID): BarResult['focus'] {
  const occ = song.arrangement.find((o) => o.id === occurrenceId);
  const line = occ && song.sections[occ.sectionId]?.lines[0];
  return occ && line ? { occurrenceId, lineId: line.id } : null;
}

/** How many times each section is played, by section id (prototype `docHTML`'s `cnt`). */
export function playCounts(song: Song): Record<ID, number> {
  const counts: Record<ID, number> = {};
  for (const o of song.arrangement) counts[o.sectionId] = (counts[o.sectionId] ?? 0) + 1;
  return counts;
}

export function linkedLabel(count: number): string {
  return `Linked ×${count}`;
}

export function linkedInfo(kind: SectionKind, count: number): string {
  return `Edits here change all ${count} copies of this ${kind}.`;
}

/** Make unique from the banner (prototype `makeUnique`). */
export function uniqueAt(song: Song, occurrenceId: ID, makeId?: IdFactory): { song: Song; message: string } | null {
  const occ = song.arrangement.find((o) => o.id === occurrenceId);
  if (!occ || occurrenceCount(song, occ.sectionId) < 2) return null;
  const r = makeUnique(song, occurrenceId, makeId);
  return r ? { song: r.song, message: UNIQUE } : null;
}

/** The accessibility label of the bar's chorus button. */
export function chorusButtonLabel(song: Song): string {
  return song.arrangement.some((o) => song.sections[o.sectionId]?.kind === 'chorus') ? 'Repeat chorus' : 'Add chorus';
}
