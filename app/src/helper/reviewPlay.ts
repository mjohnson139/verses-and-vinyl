import { contentSignature, songHelper } from '@verses-and-vinyl/domain';
import type { ID, LyricLine, SectionKind, Song } from '@verses-and-vinyl/domain';
import { CHANGED_MESSAGE } from './songChat';

type Change = songHelper.Change;
type Review = songHelper.Review;
type ProposalLine = Review['proposal']['sections'][number]['lines'][number];

/** How long one change plays before the next (prototype `playStep`): 30 ms a letter plus 0.5 s, from 0.8 s to 2.6 s. */
export const STEP_MIN_MS = 800;
export const STEP_MAX_MS = 2600;
const STEP_PER_LETTER_MS = 30;
const STEP_BASE_MS = 500;

/** The text a change brings, as the prototype measures it for its timing. */
function changeText(c: Change): string {
  if (c.type === 'edit' || c.type === 'add') return c.to.text;
  if (c.type === 'del') return '';
  return Array.isArray(c.to) ? c.to.join(' → ') : String(c.to);
}

export function stepDelay(c: Change): number {
  return Math.min(STEP_MAX_MS, Math.max(STEP_MIN_MS, changeText(c).length * STEP_PER_LETTER_MS + STEP_BASE_MS));
}

/** One change while the review plays: not shown yet, showing now, or shown. */
export type Phase = 'pending' | 'live' | 'done';

export interface Play {
  /** Changes shown so far; the last of them is the live one. */
  shown: number;
  playing: boolean;
}

/** With reduced motion, everything is shown at once (prototype `startPlay` calls `skipPlay`). */
export function startPlay(total: number, reducedMotion: boolean): Play {
  return reducedMotion || total === 0 ? { shown: total, playing: false } : { shown: 1, playing: true };
}

/** After a change's delay: show the next one, or stop. */
export function nextPlay(p: Play, total: number): Play {
  return p.shown >= total ? { shown: total, playing: false } : { shown: p.shown + 1, playing: true };
}

export function phaseOf(p: Play, index: number): Phase {
  if (!p.playing) return 'done';
  if (index < p.shown - 1) return 'done';
  return index === p.shown - 1 ? 'live' : 'pending';
}

/** Skipped changes are held as a set of ids; everything starts kept. */
export const toggleSkip = (off: ReadonlySet<string>, id: string): Set<string> => {
  const next = new Set(off);
  if (!next.delete(id)) next.add(id);
  return next;
};
export const skipAll = (review: Review): Set<string> => new Set(review.changes.map((c) => c.id));
export const keptIds = (review: Review, off: ReadonlySet<string>): string[] => review.changes.map((c) => c.id).filter((id) => !off.has(id));

export type ApplyResult = { ok: true; song: Song } | { ok: false; message: string };

/**
 * Apply the kept changes to `base`. Refused if `current` is not the song the review was made from.
 * The caller commits the song as one undo step.
 */
export function applyReview(base: Song, current: Song, review: Review, kept: string[]): ApplyResult {
  if (contentSignature(current) !== contentSignature(base)) return { ok: false, message: CHANGED_MESSAGE };
  return { ok: true, song: songHelper.applyChanges(base, review, kept) };
}

type MetaChange = Extract<Change, { type: 'meta' }>;
type StructureChange = Extract<Change, { type: 'structure' }>;
type RenameChange = Extract<Change, { type: 'rename' }>;

/** What the review shows, top to bottom (prototype `reviewHTML`). Each block names the change that plays it. */
export type Block =
  | { type: 'details'; key: string; metas: MetaChange[]; structure: StructureChange | null }
  | { type: 'section'; key: string; kind: SectionKind; name: string; rename: RenameChange | null; lines: songHelper.MergedLine[] }
  /** A new section: its lines come with the structure change. */
  | { type: 'new'; key: string; kind: SectionKind; name: string; lines: ProposalLine[]; change: StructureChange }
  | { type: 'gone'; key: string; kind: SectionKind; name: string; lines: LyricLine[]; change: StructureChange };

export function reviewBlocks(base: Song, review: Review): Block[] {
  const structure = (review.changes.find((c) => c.type === 'structure') as StructureChange | undefined) ?? null;
  const metas = review.changes.filter((c): c is MetaChange => c.type === 'meta');
  const blocks: Block[] = [];
  if (metas.length || structure) blocks.push({ type: 'details', key: 'details', metas, structure });
  const baseOrder = base.arrangement.map((o) => o.sectionId);
  const shown: ID[] = [];
  for (const id of structure ? review.proposal.arrangement : baseOrder) if (!shown.includes(id)) shown.push(id);
  for (const id of shown) {
    const bs = base.sections[id];
    if (!bs) {
      const ps = review.proposal.sections.find((p) => p.id === id);
      if (ps && structure) blocks.push({ type: 'new', key: id, kind: ps.kind, name: ps.name, lines: ps.lines, change: structure });
      continue;
    }
    const rename = (review.changes.find((c) => c.type === 'rename' && c.sectionId === id) as RenameChange | undefined) ?? null;
    const lines = review.merged[id] ?? bs.lines.map((from) => ({ kind: 'same' as const, from }));
    blocks.push({ type: 'section', key: id, kind: bs.kind, name: bs.name, rename, lines });
  }
  if (structure) {
    const gone = baseOrder.filter((id, i) => baseOrder.indexOf(id) === i && !review.proposal.arrangement.includes(id));
    for (const id of gone) {
      const bs = base.sections[id];
      if (bs) blocks.push({ type: 'gone', key: `gone:${id}`, kind: bs.kind, name: bs.name, lines: bs.lines, change: structure });
    }
  }
  return blocks;
}

/** The ids of the changes a block plays, so the review can scroll to it. */
export function blockChangeIds(b: Block): string[] {
  if (b.type === 'details') return [...b.metas.map((m) => m.id), ...(b.structure ? [b.structure.id] : [])];
  if (b.type === 'section') return [...(b.rename ? [b.rename.id] : []), ...b.lines.flatMap((l) => (l.kind === 'same' ? [] : [l.changeId]))];
  return [b.change.id];
}

export const META_LABEL: Record<songHelper.MetaField, string> = { title: 'Title', sound: 'Sound', key: 'Key', bpm: 'Tempo', instrumental: 'Instrumental' };

/** Prototype `fv`: a song detail as the review shows it. */
export function metaText(field: songHelper.MetaField, value: string | number | boolean): string {
  if (field === 'instrumental') return value ? 'Yes' : 'No';
  if (field === 'bpm') return value ? `${value} bpm` : 'not set';
  return String(value || '') || 'not set';
}
