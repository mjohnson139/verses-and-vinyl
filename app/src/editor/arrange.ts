import { occurrenceCount } from '@verses-and-vinyl/domain';
import type { ID, SectionKind, Song } from '@verses-and-vinyl/domain';
import { runSongAction } from '../store/actions';
import { playCounts } from './sections';

export const ARRANGE_TITLE = 'Arrange song';
export const ARRANGE_HINT = 'Move parts up or down, or delete them. Undo brings anything back.';
export const ARRANGE_EMPTY = 'No sections left. Add one from the bar below the song.';

export interface ArrangeRow {
  occurrenceId: ID;
  /** Play number: the place in the arrangement, counted even past a skipped row (prototype `i + 1`). */
  number: number;
  name: string;
  kind: SectionKind;
  /** The section plays more than once. */
  linked: boolean;
  firstLine: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  highlighted: boolean;
}

/** Prototype `arrangeHTML`'s rows. An occurrence whose section is missing gets no row. */
export function arrangeRows(song: Song, focusId: ID | null): ArrangeRow[] {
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
      linked: (counts[section.id] ?? 0) > 1,
      firstLine: section.lines.find((l) => l.text.trim())?.text ?? 'Empty',
      canMoveUp: i > 0,
      canMoveDown: i < last,
      highlighted: occ.id === focusId,
    });
  });
  return rows;
}

/** Accessibility labels for a row's buttons. */
export function arrangeLabels(name: string): { up: string; down: string; del: string } {
  return { up: `Move ${name} up`, down: `Move ${name} down`, del: `Delete ${name}` };
}

/** The section header's "⋯" button label. */
export function arrangeButtonLabel(name: string): string {
  return `Move or delete ${name}`;
}

/** Prototype `moveOcc`: the moved part stays highlighted. At either end the song is the same object. */
export function moveAt(song: Song, occurrenceId: ID, dir: -1 | 1): { song: Song; focusId: ID } {
  return { song: runSongAction(song, 'moveSection', { occurrenceId, delta: dir }), focusId: occurrenceId };
}

export function deleteMessage(name: string, othersLeft: number): string {
  return othersLeft > 0 ? `Removed one ${name}. The other copies stay.` : `Deleted ${name}`;
}

/** Prototype `deleteOcc`: the next part (or the new last one) is highlighted. null for an unknown id. */
export function deleteAt(song: Song, occurrenceId: ID): { song: Song; focusId: ID | null; message: string } | null {
  const idx = song.arrangement.findIndex((o) => o.id === occurrenceId);
  const occ = song.arrangement[idx];
  if (!occ) return null;
  const next = runSongAction(song, 'removeSection', { occurrenceId });
  const rest = next.arrangement;
  const focusId = rest.length ? (rest[Math.min(idx, rest.length - 1)]?.id ?? null) : null;
  return { song: next, focusId, message: deleteMessage(song.sections[occ.sectionId]?.name ?? 'section', occurrenceCount(song, occ.sectionId) - 1) };
}
