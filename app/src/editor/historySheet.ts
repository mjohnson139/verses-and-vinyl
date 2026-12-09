/**
 * Rules for the History sheet and the compare view (prototype `historyHTML`,
 * `saveVersion`, `compareVersion`, `applyReview`, `reviewBarHTML`). Pure: no React.
 */
import { applyChanges, checkpoint, makeVersion, sameContent, snapshotOf } from '@verses-and-vinyl/domain';
import type { Change, IdFactory, Review, Song, Version } from '@verses-and-vinyl/domain';
import { ago } from '../library/library';

/** What the editor needs from the store for one song's versions. */
export interface VersionsPort {
  list(): Promise<Version[]>;
  save(version: Version): Promise<void>;
}

export interface VersionRow {
  id: string;
  title: string;
  meta: string;
  matchesNow: boolean;
}

export const TOAST = {
  saved: 'Version saved',
  restored: 'Version restored',
  nothingKept: 'Nothing kept, so nothing changed',
  matches: 'That version matches your song now',
  unreadable: "Couldn't read that version",
} as const;

export function versionRow(version: Version, song: Song, now: number): VersionRow {
  const who = version.by === 'device' ? 'Another device' : 'You';
  return {
    id: version.id,
    title: version.msg,
    meta: `${who} · ${ago(version.at, now)}`,
    matchesNow: sameContent(version.snapshot, snapshotOf(song)),
  };
}

/** The History sheet's words (owner, 2026-12-06: a fun record crate, not a plain list). */
export const HISTORY_COPY = {
  title: 'History',
  sub: 'Each saved version is a record. Spin one to compare it.',
  press: 'Press a new record',
  placeholder: 'Name this version (optional)',
  save: 'Save version',
  emptyTitle: 'No versions yet',
  emptyText: 'Save a version and it shows up here.',
  nowPlaying: 'matches now',
  compare: 'Compare',
} as const;

/** "1 record", "3 records": the crate's count. */
export function crateCount(n: number): string {
  return n === 1 ? '1 record' : `${n} records`;
}

/** Record label colours: bright, and each one readable under white text. */
export const LABELS = ['#D6246A', '#6A4BF0', '#F08A24', '#1FA37A', '#2F7BE0', '#C23BD4', '#E0453A', '#0E9AA7'] as const;

/** A version's label colour: the same version always gets the same colour. */
export function labelColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return LABELS[h % LABELS.length]!;
}

export function compareSummary(version: Version, now: number): string {
  return `This is what restoring “${version.msg}” from ${ago(version.at, now)} would change. Keep the parts you want back.`;
}

/** A song with no title and no words is discarded when the songwriter leaves it, so it gets no version. */
export function shouldCheckpoint(song: Song): boolean {
  if (song.title.trim()) return true;
  return Object.values(song.sections).some((s) => s.lines.some((l) => l.text.trim()));
}

/** A value of a "Song details" change as shown (prototype `fv`). */
export function fieldText(change: Extract<Change, { type: 'meta' }>, side: 'from' | 'to'): string {
  const v = change[side];
  if (change.field === 'bpm') return v ? `${v} bpm` : 'not set';
  return String(v ?? '') || 'not set';
}

export const FIELD_LABEL = { title: 'Title', key: 'Key', bpm: 'Tempo' } as const;

export type RestorePlan =
  | { message: typeof TOAST.nothingKept }
  | { before: Version | null; song: Song; after: Version; message: typeof TOAST.restored };

/** Prototype `applyReview` for a history compare: keep "Your edits", apply what was kept, note the restore. */
export function restorePlan(
  versions: Version[],
  song: Song,
  review: Review,
  kept: (index: number) => boolean,
  version: Version,
  at: number,
  makeId?: IdFactory,
): RestorePlan {
  if (!review.changes.some((_, i) => kept(i))) return { message: TOAST.nothingKept };
  const before = checkpoint(versions, song, at, makeId);
  const next = applyChanges(song, review, kept, makeId);
  // One ms after "Your edits", so the restore note always lists above it (the store sorts by time, then by random id).
  const after = makeVersion(next, `Restored from “${version.msg}”`, 'you', at + 1, makeId);
  return { before, song: next, after, message: TOAST.restored };
}
