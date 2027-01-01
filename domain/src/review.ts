/**
 * Compare a saved version with the current song, change by change, and apply
 * the changes the songwriter keeps. Ported from prototype/index.html:
 * `propFromSong`, `mergeRaw`, `buildReview` and `applyChanges`. The parked
 * `sound`/`instrumental` fields are not compared and stay as they are.
 */
import { barsToText, cleanSectionChart, formatTime, setSectionChart, setSongInfo } from './chart';
import type { SongInfo } from './chart';
import { newId } from './ids';
import { mergeSection } from './lineDiff';
import type { BarRow, ChordAnchor, ID, IdFactory, LyricLine, Section, SectionKind, SectionOccurrence, Song, SongSnapshot } from './types';

export type MetaField = 'title' | 'key' | 'bpm' | 'capo' | 'meter' | 'writer' | 'copyright' | 'playNote' | 'shapes' | 'startTimes';
const META_FIELDS = ['title', 'key', 'bpm', 'capo', 'meter', 'writer', 'copyright', 'playNote'] as const satisfies readonly MetaField[];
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
  bars?: BarRow[];
  playNote?: string;
}

/** The version, shaped for comparison with the current song (the prototype's `prop`). */
export interface Proposal {
  title: string;
  key: string;
  bpm: number | '';
  /** Capo, meter, credits and the playing note. */
  info: SongInfo;
  sections: ProposalSection[];
  shapes?: Song['shapes'];
  /** Section ids in play order. */
  arrangement: ID[];
  /** When each part of `arrangement` starts, in seconds. */
  startTimes: (number | undefined)[];
}

export type SectionChart = Pick<Section, 'bars' | 'playNote'>;
const chartOf = (s: SectionChart): SectionChart => cleanSectionChart({ bars: s.bars, playNote: s.playNote });
/** A section's bar map and note as text, to show and to compare. */
export const chartText = (c: SectionChart): string => [barsToText(c.bars), c.playNote ?? ''].filter(Boolean).join('\n');

export type Change =
  | { type: 'meta'; field: MetaField; from: MetaValue; to: MetaValue }
  | { type: 'structure'; from: string[]; to: string[] }
  | { type: 'rename'; sectionId: ID; from: string; to: string }
  /** The bar map and the playing note of a section, together. */
  | { type: 'chart'; sectionId: ID; from: SectionChart; to: SectionChart }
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

/** 'D/F# 2x0232 · G 320033', to show and to compare. A fret over 9 is in brackets. */
const shapesText = (shapes: Song['shapes']): string =>
  Object.entries(shapes ?? {})
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([symbol, frets]) => `${symbol} ${frets.map((f) => (f === null ? 'x' : f > 9 ? `(${f})` : f)).join('')}`)
    .join(' · ');
const timesText = (names: string[], times: (number | undefined)[]): string => names.flatMap((n, i) => (times[i] === undefined ? [] : [`${n} ${formatTime(times[i])}`])).join(' · ');
/** Start times by part: the second Chorus of one order is the second Chorus of the other, wherever it moved. */
const timeKeys = (ids: ID[], times: (number | undefined)[]): Map<string, number | undefined> => {
  const count = new Map<ID, number>();
  return new Map(
    ids.map((id, i) => {
      const k = count.get(id) ?? 0;
      count.set(id, k + 1);
      return [`${id}/${k}`, times[i]];
    }),
  );
};

const copyAnchors = (chords: ChordAnchor[]): ChordAnchor[] => chords.map((c) => ({ ...c }));

/** Prototype `propFromSong`. */
export function proposalFromSnapshot(base: Song, snapshot: SongSnapshot): Proposal {
  const played = snapshot.arrangement.filter((o) => snapshot.sections[o.sectionId]);
  const order: ID[] = [];
  for (const o of snapshot.arrangement) {
    if (!order.includes(o.sectionId) && snapshot.sections[o.sectionId]) order.push(o.sectionId);
  }
  return {
    title: snapshot.title,
    key: snapshot.key || '',
    bpm: snapshot.bpm || '',
    info: { capo: snapshot.capo, meter: snapshot.meter, writer: snapshot.writer, copyright: snapshot.copyright, playNote: snapshot.playNote },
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
        ...chartOf(s),
      };
    }),
    ...(snapshot.shapes ? { shapes: snapshot.shapes } : {}),
    arrangement: played.map((o) => o.sectionId),
    startTimes: played.map((o) => o.startsAt),
  };
}

const metaOf = (src: { title: string; key?: string; bpm?: number | null } & SongInfo, f: (typeof META_FIELDS)[number]): MetaValue => {
  const v = f === 'bpm' ? src.bpm || '' : src[f];
  return v == null ? '' : v;
};

/** Prototype `propFromSong` + `buildReview`. */
export function buildReview(base: Song, snapshot: SongSnapshot): Review {
  const proposal = proposalFromSnapshot(base, snapshot);
  const changes: Change[] = [];
  const merged: Record<ID, MergedLine[]> = {};
  const propMeta = { title: proposal.title, key: proposal.key, bpm: proposal.bpm || null, ...proposal.info };
  for (const field of META_FIELDS) {
    const from = metaOf(base, field);
    const to = metaOf(propMeta, field);
    if (String(from).trim() !== String(to).trim()) changes.push({ type: 'meta', field, from, to });
  }
  const baseOrder = base.arrangement.map((o) => o.sectionId);
  const nameOf = (id: ID) => proposal.sections.find((p) => p.id === id)?.name ?? base.sections[id]?.name ?? '?';
  if (baseOrder.join('|') !== proposal.arrangement.join('|')) {
    changes.push({ type: 'structure', from: baseOrder.map(nameOf), to: proposal.arrangement.map(nameOf) });
  }
  const shapes = { from: shapesText(base.shapes), to: shapesText(proposal.shapes) };
  if (shapes.from !== shapes.to) changes.push({ type: 'meta', field: 'shapes', ...shapes });
  const baseTimes = base.arrangement.map((o) => o.startsAt);
  const was = timeKeys(baseOrder, baseTimes);
  // Only parts in both orders: a part that comes or goes brings its own time with the order.
  if ([...timeKeys(proposal.arrangement, proposal.startTimes)].some(([k, t]) => was.has(k) && was.get(k) !== t)) {
    changes.push({ type: 'meta', field: 'startTimes', from: timesText(baseOrder.map(nameOf), baseTimes), to: timesText(proposal.arrangement.map(nameOf), proposal.startTimes) });
  }
  const order: ID[] = [];
  for (const id of [...proposal.arrangement, ...baseOrder]) if (!order.includes(id)) order.push(id);
  for (const p of proposal.sections) if (!order.includes(p.id)) order.push(p.id);
  for (const sectionId of order) {
    const bs = base.sections[sectionId];
    const ps = proposal.sections.find((p) => p.id === sectionId);
    if (!bs || !ps) continue;
    if (ps.name.trim() && ps.name !== bs.name) changes.push({ type: 'rename', sectionId, from: bs.name, to: ps.name });
    if (chartText(bs) !== chartText(ps)) changes.push({ type: 'chart', sectionId, from: chartOf(bs), to: chartOf(ps) });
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

const withStart = (o: SectionOccurrence, startsAt: number | undefined): SectionOccurrence => ({ id: o.id, sectionId: o.sectionId, ...(startsAt === undefined ? {} : { startsAt }) });

/** Prototype `applyChanges`. kept(i) false skips change i. Returns a new song with the base's id; the caller stamps `updatedAt`. */
export function applyChanges(base: Song, review: Review, kept: (index: number) => boolean = () => true, makeId: IdFactory = newId): Song {
  const on = (i: number) => kept(i);
  let out: Song = { ...base };
  const sections: Record<ID, Section> = { ...base.sections };
  const fresh = (c: { symbol: string; offset: number }): ChordAnchor => ({ id: makeId(), symbol: c.symbol, offset: c.offset });
  const emptyLine = (): LyricLine => ({ id: makeId(), text: '', chords: [] });
  const newLine = (l: ProposalLine): LyricLine => ({ id: makeId(), text: l.text, chords: l.chords.map(fresh) });

  review.changes.forEach((c, i) => {
    if (!on(i)) return;
    if (c.type === 'meta') {
      if (c.field === 'bpm') out.bpm = c.to === '' || c.to == null ? null : Number(c.to);
      else if (c.field === 'title' || c.field === 'key') out[c.field] = String(c.to ?? '');
      else if (c.field === 'shapes') {
        delete out.shapes;
        if (review.proposal.shapes) out.shapes = { ...review.proposal.shapes };
      } else if (c.field === 'startTimes') return; // after the order, below
      else out = setSongInfo(out, { [c.field]: c.to });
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
    out.arrangement = review.proposal.arrangement.map((sectionId, at) => {
      if (!sections[sectionId]) {
        // A section only the version has: recreate it with its id and fresh line and chord ids.
        const ps = review.proposal.sections.find((p) => p.id === sectionId) as ProposalSection;
        sections[sectionId] = {
          id: sectionId,
          kind: ps.kind,
          name: ps.name,
          lines: ps.lines.length ? ps.lines.map(newLine) : [emptyLine()],
          ...chartOf(ps),
        };
      }
      const k = pool.findIndex((o) => o.sectionId === sectionId);
      return k >= 0 ? (pool.splice(k, 1)[0] as Song['arrangement'][number]) : withStart({ id: makeId(), sectionId }, review.proposal.startTimes[at]);
    });
  }
  if (review.changes.some((c, i) => c.type === 'meta' && c.field === 'startTimes' && on(i))) {
    const times = timeKeys(review.proposal.arrangement, review.proposal.startTimes);
    const keys = [...timeKeys(out.arrangement.map((o) => o.sectionId), []).keys()];
    out.arrangement = out.arrangement.map((o, i) => (times.has(keys[i]!) ? withStart(o, times.get(keys[i]!)) : o));
  }
  out.sections = sections;
  review.changes.forEach((c, i) => {
    if (c.type === 'chart' && on(i)) out = setSectionChart(out, c.sectionId, { bars: c.to.bars ?? null, playNote: c.to.playNote ?? null });
  });
  return out;
}

export function keptCount(review: Review, kept: (index: number) => boolean): number {
  return review.changes.filter((_, i) => kept(i)).length;
}
