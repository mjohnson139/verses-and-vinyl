import { occurrenceCount } from '@verses-and-vinyl/domain';
import type { ID, IdFactory, SectionKind, Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';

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

/** A bar button (prototype `barHTML`, `addSection`, `repeatChorus`): the catalog's `addSection` and `repeatChorus`. */
export function fromBar(song: Song, action: BarAction, makeId?: IdFactory): BarResult {
  const ctx = { makeId };
  if (action === 'chorus') {
    const linked = song.arrangement.some((o) => song.sections[o.sectionId]?.kind === 'chorus');
    const next = runSongAction(song, 'repeatChorus', {}, ctx);
    const added = next.arrangement[next.arrangement.length - 1];
    if (linked) return { song: next, focus: null, message: REPEATED };
    return { song: next, focus: added ? focusOf(next, added.id) : null, message: null };
  }
  const next = runSongAction(song, 'addSection', { kind: action }, ctx);
  const added = next.arrangement[next.arrangement.length - 1];
  return { song: next, focus: added ? focusOf(next, added.id) : null, message: null };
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
  if (!occ || !song.sections[occ.sectionId] || occurrenceCount(song, occ.sectionId) < 2) return null;
  return { song: runSongAction(song, 'unlinkSection', { occurrenceId }, { makeId }), message: UNIQUE };
}

/** The accessibility label of the bar's chorus button. */
export function chorusButtonLabel(song: Song): string {
  return song.arrangement.some((o) => song.sections[o.sectionId]?.kind === 'chorus') ? 'Repeat chorus' : 'Add chorus';
}
