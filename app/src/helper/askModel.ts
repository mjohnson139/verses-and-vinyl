/**
 * The pure parts of the Ask sheet (epic #137, #148): the chips, the words, and what a review row shows.
 * No React here, so Vitest can test them.
 */
import { applyProposal, type AppState, type ProposalRow } from '@verses-and-vinyl/domain';
import type { ProviderErrorCode } from './chatProvider';
import { ERROR_COPY } from './songChat';

export interface AskChip {
  label: string;
  /** What goes in the box. */
  text: string;
  /** Where the cursor goes, as a character index. The end of the text when not set. */
  cursor?: number;
}

export const MAKE_ALBUM_TEXT = 'Make an album called ';

export const ASK_CHIPS: readonly AskChip[] = [
  { label: 'Make an album called …', text: MAKE_ALBUM_TEXT },
  // The cursor sits between the two spaces, where the number goes.
  { label: 'Put my … songs on an album', text: 'Put my  songs on an album', cursor: 'Put my '.length },
  { label: 'New song in D, folk, slow', text: 'New song in D, folk, slow' },
  { label: 'Start a song on G C Em D', text: 'Start a song on G C Em D' },
  { label: 'Which songs are unfinished?', text: 'Which songs are unfinished?' },
];

export interface BoxFill {
  text: string;
  cursor: number;
}

/** What a chip (or a pre-fill from outside) puts in the box. */
export function boxFill(text: string, cursor?: number): BoxFill {
  return { text, cursor: Math.min(Math.max(cursor ?? text.length, 0), text.length) };
}
export const chipFill = (chip: AskChip): BoxFill => boxFill(chip.text, chip.cursor);

export const ASK_COPY = {
  title: 'Ask',
  placeholder: 'What should the helper do in the app? For example: put my road songs on an album',
  send: 'Ask',
  stop: 'Stop',
  working: 'Thinking…',
  apply: 'Apply',
  discard: 'Discard',
  done: 'Done',
  keep: 'Keep',
  skip: 'Skip',
  stale: 'Some songs changed while the helper worked. Check the list before you apply.',
  nothingApplied: 'Nothing could be applied. The songs changed. Ask again.',
  unreadableBand: 'A song could not be read, so the band cannot be deleted.',
  skipBandRow: 'Skip that row to apply the rest.',
} as const;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The one quiet line for calls that were dropped, or null when none were. */
export const droppedLine = (n: number): string | null => (n > 0 ? `${count(n, 'change', 'changes')} could not be made` : null);

/** Quiet lines of the review and the toast. */
export const unreadableLine = (n: number): string | null => (n > 0 ? `${count(n, 'song', 'songs')} could not be read` : null);
export const skippedLine = (n: number): string => `${count(n, 'change was', 'changes were')} skipped because the song changed`;

export const appliedText = (n: number): string => `Applied ${count(n, 'change', 'changes')}`;

export const errorText = (code: ProviderErrorCode): string => ERROR_COPY[code];

export interface RowView {
  id: string;
  summary: string;
  /** Starts as Skip: shown with a mark and a reason. */
  startsSkipped: boolean;
  mark: string | null;
}

/** What one review row shows. A row that starts as Skip says why. */
export function rowView(row: ProposalRow): RowView {
  const startsSkipped = !row.keep;
  const mark = !startsSkipped ? null : row.destructive ? 'Deletes. Starts as Skip.' : 'Takes out words. Starts as Skip.';
  return { id: row.id, summary: row.summary, startsSkipped, mark };
}

/** The keep switches a review starts with, by row id. */
export const initialKeeps = (rows: readonly ProposalRow[]): Record<string, boolean> => Object.fromEntries(rows.map((r) => [r.id, r.keep]));

/** The rows with the songwriter's keep or skip choices. */
export const withKeeps = (rows: readonly ProposalRow[], keeps: Record<string, boolean>): ProposalRow[] =>
  rows.map((r) => ({ ...r, keep: keeps[r.id] ?? r.keep }));

export const keptCount = (rows: readonly ProposalRow[], keeps: Record<string, boolean>): number => rows.filter((r) => keeps[r.id] ?? r.keep).length;

/**
 * True when a song, album or band that a kept row names changed since the helper started (a different updatedAt, or
 * added or gone). A change to something no kept row names does not count.
 */
export function changedWhileWorking(base: AppState, current: AppState, rows: readonly ProposalRow[]): boolean {
  const kept = rows.filter((r) => r.keep);
  if (kept.length === 0) return false;
  // A dry run on the current state: it only reads which named items differ from `base`.
  const dry = applyProposal(current, kept, { now: 0, makeId: () => 'dry-run' }, base);
  return Object.values(dry.changedSince).some((ids) => ids.length > 0);
}
