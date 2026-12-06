/**
 * Compare a saved version with the current song, change by change, and apply
 * the changes the songwriter keeps. Ported from prototype/index.html:
 * `propFromSong`, `mergeRaw`, `buildReview` and `applyChanges`. The parked
 * `sound`/`instrumental` fields are not compared and stay as they are.
 */
import { newId } from './ids';
import type { ChordAnchor, ID, IdFactory, LyricLine, Section, SectionKind, Song, SongSnapshot } from './types';

export type MetaField = 'title' | 'key' | 'bpm';
type MetaValue = string | number | null;

/** A line of the version. `id` is the current song's line id when the line exists there, else null. */
export interface ProposalLine {
  id: ID | null;
  text: string;
  chords: ChordAnchor[];
}

export interface ProposalSection {
  id: ID;
  kind: SectionKind;
  name: string;
  lines: ProposalLine[];
}

/** The version, shaped for comparison with the current song (the prototype's `prop`). */
export interface Proposal {
  title: string;
  key: string;
  bpm: number | '';
  sections: ProposalSection[];
  /** Section ids in play order. */
  arrangement: ID[];
}

export type Change =
  | { type: 'meta'; field: MetaField; from: MetaValue; to: MetaValue }
  | { type: 'structure'; from: string[]; to: string[] }
  | { type: 'rename'; sectionId: ID; from: string; to: string }
  | { type: 'edit'; sectionId: ID; from: LyricLine; to: ProposalLine }
  | { type: 'add'; sectionId: ID; to: ProposalLine }
  | { type: 'del'; sectionId: ID; from: LyricLine };

export type MergedLine =
  | { kind: 'same'; from: LyricLine }
  | { kind: 'edit'; from: LyricLine; to: ProposalLine; change: number }
  | { kind: 'add'; to: ProposalLine; change: number }
  | { kind: 'del'; from: LyricLine; change: number };

export interface Review {
  /** The current song. */
  base: Song;
  proposal: Proposal;
  changes: Change[];
  /** Per section present in both, its lines with the changes marked. */
  merged: Record<ID, MergedLine[]>;
}

// Same as the private helper in versions.ts (prototype `lineSig`).
const lineSig = (l: { text: string; chords: ChordAnchor[] }) =>
  `${l.text}§${l.chords
    .slice()
    .sort((a, b) => a.offset - b.offset)
    .map((c) => `${c.offset}:${c.symbol}`)
    .join(',')}`;

const copyAnchors = (chords: ChordAnchor[]): ChordAnchor[] => chords.map((c) => ({ ...c }));

/** Prototype `propFromSong`. */
export function proposalFromSnapshot(base: Song, snapshot: SongSnapshot): Proposal {
  const order: ID[] = [];
  for (const o of snapshot.arrangement) {
    if (!order.includes(o.sectionId) && snapshot.sections[o.sectionId]) order.push(o.sectionId);
  }
  return {
    title: snapshot.title,
    key: snapshot.key || '',
    bpm: snapshot.bpm || '',
    sections: order.map((id) => {
      const s = snapshot.sections[id] as Section;
      const bs = base.sections[id];
      return {
        id,
        kind: s.kind,
        name: s.name,
        lines: s.lines.map((l) => ({
          id: bs && bs.lines.some((b) => b.id === l.id) ? l.id : null,
          text: l.text,
          chords: copyAnchors(l.chords),
        })),
      };
    }),
    arrangement: snapshot.arrangement.map((o) => o.sectionId).filter((id) => snapshot.sections[id]),
  };
}

/** Prototype `mergeRaw`: a deleted line goes after its nearest surviving earlier neighbour. */
type RawItem = { kind: 'same' | 'edit' | 'add' | 'del'; from?: LyricLine; to?: ProposalLine };

function mergeSection(bs: Section, ps: ProposalSection): RawItem[] {
  const byId: Record<ID, LyricLine> = {};
  const items: RawItem[] = [];
  const seen = new Set<ID>();
  for (const l of bs.lines) byId[l.id] = l;
  for (const pl of ps.lines) {
    const bl = pl.id ? byId[pl.id] : undefined;
    if (bl && !seen.has(bl.id)) {
      seen.add(bl.id);
      items.push(lineSig(bl) === lineSig(pl) ? { kind: 'same', from: bl } : { kind: 'edit', from: bl, to: pl });
    } else items.push({ kind: 'add', to: pl });
  }
  bs.lines.forEach((bl, j) => {
    if (seen.has(bl.id)) return;
    let at = 0;
    for (let k = j - 1; k >= 0; k--) {
      const prev = (bs.lines[k] as LyricLine).id;
      const idx = items.findIndex((it) => it.from && it.from.id === prev);
      if (idx >= 0) {
        at = idx + 1;
        break;
      }
    }
    items.splice(at, 0, { kind: 'del', from: bl });
  });
  return items;
}

const metaOf = (src: { title: string; key?: string; bpm?: number | null }, f: MetaField): MetaValue => {
  const v = f === 'bpm' ? src.bpm || '' : src[f];
  return v == null ? '' : v;
};

/** Prototype `propFromSong` + `buildReview`. */
export function buildReview(base: Song, snapshot: SongSnapshot): Review {
  const proposal = proposalFromSnapshot(base, snapshot);
  const changes: Change[] = [];
  const merged: Record<ID, MergedLine[]> = {};
  const propMeta = { title: proposal.title, key: proposal.key, bpm: proposal.bpm || null };
  for (const field of ['title', 'key', 'bpm'] as const) {
    const from = metaOf(base, field);
    const to = metaOf(propMeta, field);
    if (String(from).trim() !== String(to).trim()) changes.push({ type: 'meta', field, from, to });
  }
  const baseOrder = base.arrangement.map((o) => o.sectionId);
  const nameOf = (id: ID) => proposal.sections.find((p) => p.id === id)?.name ?? base.sections[id]?.name ?? '?';
  if (baseOrder.join('|') !== proposal.arrangement.join('|')) {
    changes.push({ type: 'structure', from: baseOrder.map(nameOf), to: proposal.arrangement.map(nameOf) });
  }
  const order: ID[] = [];
  for (const id of [...proposal.arrangement, ...baseOrder]) if (!order.includes(id)) order.push(id);
  for (const p of proposal.sections) if (!order.includes(p.id)) order.push(p.id);
  for (const sectionId of order) {
    const bs = base.sections[sectionId];
    const ps = proposal.sections.find((p) => p.id === sectionId);
    if (!bs || !ps) continue;
    if (ps.name.trim() && ps.name !== bs.name) changes.push({ type: 'rename', sectionId, from: bs.name, to: ps.name });
    merged[sectionId] = mergeSection(bs, ps).map((it) => {
      if (it.kind === 'same') return it as MergedLine;
      const change = changes.length;
      const { kind, ...ends } = it;
      changes.push({ type: kind, sectionId, ...ends } as Change);
      return { ...it, change } as MergedLine;
    });
  }
  return { base, proposal, changes, merged };
}

/** Prototype `applyChanges`. kept(i) false skips change i. Returns a new song with the base's id; the caller stamps `updatedAt`. */
export function applyChanges(base: Song, review: Review, kept: (index: number) => boolean = () => true, makeId: IdFactory = newId): Song {
  const on = (i: number) => kept(i);
  const out: Song = { ...base };
  const sections: Record<ID, Section> = { ...base.sections };
  const fresh = (c: { symbol: string; offset: number }): ChordAnchor => ({ id: makeId(), symbol: c.symbol, offset: c.offset });
  const emptyLine = (): LyricLine => ({ id: makeId(), text: '', chords: [] });
  const newLine = (l: ProposalLine): LyricLine => ({ id: makeId(), text: l.text, chords: l.chords.map(fresh) });

  review.changes.forEach((c, i) => {
    if (!on(i)) return;
    if (c.type === 'meta') {
      if (c.field === 'bpm') out.bpm = c.to === '' || c.to == null ? null : Number(c.to);
      else out[c.field] = String(c.to ?? '');
    }
    if (c.type === 'rename') sections[c.sectionId] = { ...(sections[c.sectionId] as Section), name: c.to };
  });

  for (const sectionId of Object.keys(review.merged)) {
    const lines: LyricLine[] = [];
    for (const it of review.merged[sectionId] as MergedLine[]) {
      if (it.kind === 'same') lines.push(it.from);
      else if (it.kind === 'edit') {
        lines.push(on(it.change) ? { id: it.from.id, text: it.to.text, chords: it.to.chords.map(fresh) } : it.from);
      } else if (it.kind === 'add') {
        if (on(it.change)) lines.push(newLine(it.to));
      } else if (!on(it.change)) lines.push(it.from);
    }
    sections[sectionId] = { ...(sections[sectionId] as Section), lines: lines.length ? lines : [emptyLine()] };
  }

  const si = review.changes.findIndex((c) => c.type === 'structure');
  if (si >= 0 && on(si)) {
    const pool = base.arrangement.slice();
    out.arrangement = review.proposal.arrangement.map((sectionId) => {
      if (!sections[sectionId]) {
        // A section only the version has: recreate it with its id and fresh line and chord ids.
        const ps = review.proposal.sections.find((p) => p.id === sectionId) as ProposalSection;
        sections[sectionId] = {
          id: sectionId,
          kind: ps.kind,
          name: ps.name,
          lines: ps.lines.length ? ps.lines.map(newLine) : [emptyLine()],
        };
      }
      const k = pool.findIndex((o) => o.sectionId === sectionId);
      return k >= 0 ? (pool.splice(k, 1)[0] as Song['arrangement'][number]) : { id: makeId(), sectionId };
    });
  }
  out.sections = sections;
  return out;
}

export function keptCount(review: Review, kept: (index: number) => boolean): number {
  return review.changes.filter((_, i) => kept(i)).length;
}
