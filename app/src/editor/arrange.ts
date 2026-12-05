import { deleteOccurrence, moveOccurrence } from '@verses-and-vinyl/domain';
import type { ID, SectionKind, Song } from '@verses-and-vinyl/domain';
import { playCounts } from './sections';

export const ARRANGE_TITLE = 'Arrange song';
export const ARRANGE_HINT = 'Move parts up or down, or delete them. Undo brings anything back.';
export const ARRANGE_EMPTY = 'No sections left. Add one from the bar below the song.';

export interface ArrangeRow {
  occurrenceId: ID;
  /** Play order, from 1. */
  number: number;
  name: string;
  kind: SectionKind;
  /** The section plays more than once. */
  linked: boolean;
  /** The first line with words, or "Empty". */
  firstLine: string;
  canUp: boolean;
  canDown: boolean;
}

/** The sheet's rows, in play order (prototype `arrangeHTML`). A part whose section is missing has no row. */
export function arrangeRows(song: Song): ArrangeRow[] {
  const counts = playCounts(song);
  const last = song.arrangement.length - 1;
  const rows: ArrangeRow[] = [];
  song.arrangement.forEach((occ, i) => {
    const section = song.sections[occ.sectionId];
    if (!section) return;
    rows.push({
      occurrenceId: occ.id,
      number: i + 1,
      name: section.name,
      kind: section.kind,
      linked: (counts[section.id] ?? 1) > 1,
      firstLine: section.lines.find((l) => l.text.trim())?.text || 'Empty',
      canUp: i > 0,
      canDown: i < last,
    });
  });
  return rows;
}

export interface ArrangeResult {
  song: Song;
  /** The part to highlight in the sheet, or null when none is left. */
  focus: ID | null;
  /** A toast with Undo, or null. */
  message: string | null;
}

/** Prototype `moveOcc`: the moved part stays highlighted. At either end nothing changes. */
export function moveInArrange(song: Song, occurrenceId: ID, delta: -1 | 1): ArrangeResult {
  return { song: moveOccurrence(song, occurrenceId, delta), focus: occurrenceId, message: null };
}

export function deleteMessage(name: string, othersLeft: number): string {
  return othersLeft > 0 ? `Removed one ${name}. The other copies stay.` : `Deleted ${name}`;
}

/** Prototype `deleteOcc`: the next part is highlighted. The section's words stay for other copies and for Undo. */
export function deleteInArrange(song: Song, occurrenceId: ID): ArrangeResult | null {
  const r = deleteOccurrence(song, occurrenceId);
  if (!r) return null;
  return { song: r.song, focus: r.focusId, message: deleteMessage(r.section?.name ?? 'part', r.othersLeft) };
}
