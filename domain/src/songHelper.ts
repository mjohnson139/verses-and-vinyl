/**
 * The song helper's rules: propose, review, apply. Ported from
 * prototype/index.html: `aiSongJSON`, `parseProposal`, `parseCP`, `mergeRaw`,
 * `buildReview` and `applyChanges` (the review's `propFromSong` has no role
 * here: the model's output is parsed straight into a `Proposal`).
 * No network, no SDK: the prompt and the call are #63.
 *
 * Decisions (issue #62):
 * - Names: Proposal, Change, Review and buildReview/applyChanges collide with
 *   the version review in review.ts, so the index exports this module as the
 *   namespace `songHelper`.
 * - Limits as in the prototype, exported below. Output over a limit is cut to
 *   it, as the prototype does; it is not an error.
 * - `parseProposal` takes `{ song }` (what the model returns) or the song
 *   object itself (what `songForModel` makes). Only a missing `sections`
 *   array is an error ('bad_output'); every other missing or wrong field
 *   falls back to the song's own value, as the prototype does.
 * - Model ids ('s1', 'l1') are not stored: they are re-made from the base
 *   song in the same order as `songForModel`, so parse needs only the base.
 * - Each change has an id ('c0', 'c1', …); `applyChanges` takes the kept ids.
 * - Ids for new lines, chords, sections and occurrences come from an
 *   injected IdFactory (default `newId`), like the rest of the domain.
 */
import { cleanBpm, KEYS } from './details';
import { chordProLine } from './export';
import { newId } from './ids';
import type { ProposalLine, ProposalSection } from './review';
import type { ChordAnchor, ID, IdFactory, LyricLine, Section, SectionKind, Song } from './types';

export const MAX_SECTIONS = 30;
export const MAX_LINES_PER_SECTION = 80;
export const MAX_ARRANGEMENT = 40;
export const MAX_TITLE = 80;
const MAX_SOUND = 600;
const MAX_SECTION_NAME = 40;
const MAX_LINE_TEXT = 200;

const KINDS: readonly string[] = ['verse', 'chorus', 'bridge', 'intro', 'outro', 'custom'];

export type MetaField = 'title' | 'sound' | 'key' | 'bpm' | 'instrumental';
type MetaValue = string | number | boolean;

export interface Proposal {
  title: string;
  sound: string;
  key: string;
  bpm: number | '';
  instrumental: boolean;
  sections: ProposalSection[];
  /** Section ids (or 'new:…' ids for new sections) in play order. */
  arrangement: ID[];
}

export type Change =
  | { id: string; type: 'meta'; field: MetaField; from: MetaValue; to: MetaValue }
  | { id: string; type: 'structure'; from: string[]; to: string[] }
  | { id: string; type: 'rename'; sectionId: ID; from: string; to: string }
  | { id: string; type: 'edit'; sectionId: ID; from: LyricLine; to: ProposalLine }
  | { id: string; type: 'add'; sectionId: ID; to: ProposalLine }
  | { id: string; type: 'del'; sectionId: ID; from: LyricLine };

export type MergedLine =
  | { kind: 'same'; from: LyricLine }
  | { kind: 'edit'; from: LyricLine; to: ProposalLine; changeId: string }
  | { kind: 'add'; to: ProposalLine; changeId: string }
  | { kind: 'del'; from: LyricLine; changeId: string };

export interface Review {
  proposal: Proposal;
  changes: Change[];
  /** Per section present in both the song and the proposal, its lines with the changes marked. */
  merged: Record<ID, MergedLine[]>;
}

export type ParseError = { code: 'bad_output'; reason: string };
export type ParseResult = { ok: true; proposal: Proposal; summary: string } | { ok: false; error: ParseError };

/** The song as sent to a model (prototype `aiSongJSON`). */
export interface ModelSong {
  title: string;
  sound: string;
  key: string;
  bpm: number | '';
  instrumental: boolean;
  sections: { id: string; kind: SectionKind; name: string; lines: { id: string; text: string }[] }[];
  arrangement: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Sections in first-play order, the order the model ids are made in. */
function playedSectionIds(song: Song): ID[] {
  const order: ID[] = [];
  for (const o of song.arrangement) if (!order.includes(o.sectionId) && song.sections[o.sectionId]) order.push(o.sectionId);
  return order;
}

/** Model id -> real id, for sections ('s1') and lines ('l1'), in `songForModel`'s order. */
function modelIds(song: Song): { sec: Map<string, ID>; line: Map<string, ID> } {
  const sec = new Map<string, ID>();
  const line = new Map<string, ID>();
  let li = 0;
  playedSectionIds(song).forEach((id, i) => {
    sec.set(`s${i + 1}`, id);
    for (const l of (song.sections[id] as Section).lines) line.set(`l${++li}`, l.id);
  });
  return { sec, line };
}

export function songForModel(song: Song): ModelSong {
  const modelSec = new Map<ID, string>();
  let li = 0;
  const sections = playedSectionIds(song).map((id, i) => {
    const s = song.sections[id] as Section;
    modelSec.set(id, `s${i + 1}`);
    return { id: `s${i + 1}`, kind: s.kind, name: s.name, lines: s.lines.map((l) => ({ id: `l${++li}`, text: chordProLine(l) })) };
  });
  return {
    title: song.title,
    sound: song.sound || '',
    key: song.key || '',
    bpm: song.bpm || '',
    instrumental: !!song.instrumental,
    sections,
    arrangement: song.arrangement.map((o) => modelSec.get(o.sectionId)).filter((id): id is string => !!id),
  };
}

/** Prototype `parseCP`: `[G]text` to text and chords. Brackets that do not hold a chord are dropped. */
function parseChordPro(src: string, makeId: IdFactory): { text: string; chords: ChordAnchor[] } {
  let text = '';
  let last = 0;
  const found: ChordAnchor[] = [];
  const re = /\[([^\]]{1,12})\]/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    text += src.slice(last, m.index);
    const symbol = (m[1] as string).trim();
    if (/^[A-G]/.test(symbol)) found.push({ id: makeId(), symbol, offset: text.length });
    last = re.lastIndex;
  }
  text = (text + src.slice(last)).replace(/\s+$/, '').slice(0, MAX_LINE_TEXT);
  const byOffset = new Map<number, ChordAnchor>();
  for (const c of found) {
    c.offset = Math.min(c.offset, text.length);
    byOffset.set(c.offset, c);
  }
  return { text, chords: [...byOffset.values()].sort((a, b) => a.offset - b.offset) };
}

const bad = (reason: string): ParseResult => ({ ok: false, error: { code: 'bad_output', reason } });

/** Prototype `parseProposal`. Never throws; a missing or wrong field falls back to the song's own value. */
export function parseProposal(raw: unknown, base: Song, makeId: IdFactory = newId): ParseResult {
  if (!isObj(raw)) return bad('The output is not an object.');
  const s = isObj(raw.song) ? raw.song : raw;
  if (!Array.isArray(s.sections)) return bad('The song has no sections list.');
  const ids = modelIds(base);
  const proposal: Proposal = {
    title: typeof s.title === 'string' ? s.title.slice(0, MAX_TITLE) : base.title,
    sound: typeof s.sound === 'string' ? s.sound.slice(0, MAX_SOUND) : base.sound || '',
    key: s.key === '' ? '' : typeof s.key === 'string' && KEYS.includes(s.key) ? s.key : base.key || '',
    bpm: s.bpm === '' || s.bpm === null ? '' : cleanBpm(s.bpm) || base.bpm || '',
    instrumental: typeof s.instrumental === 'boolean' ? s.instrumental : !!base.instrumental,
    sections: [],
    arrangement: [],
  };
  const refs = new Map<string, ID>();
  const used = new Set<ID>();
  for (const ps of s.sections.slice(0, MAX_SECTIONS) as unknown[]) {
    if (!isObj(ps)) continue;
    let id = typeof ps.id === 'string' ? ids.sec.get(ps.id) : undefined;
    if (id && proposal.sections.some((x) => x.id === id)) continue;
    if (!id) {
      id = `new:${makeId()}`;
      if (ps.ref != null) refs.set(String(ps.ref), id);
      else if (ps.id != null) refs.set(String(ps.id), id);
    }
    const bs = base.sections[id];
    const lines = (Array.isArray(ps.lines) ? (ps.lines as unknown[]) : []).slice(0, MAX_LINES_PER_SECTION).map((pl): ProposalLine => {
      let lineId = isObj(pl) && typeof pl.id === 'string' ? ids.line.get(pl.id) : undefined;
      if (!lineId || !bs || !bs.lines.some((l) => l.id === lineId) || used.has(lineId)) lineId = undefined;
      else used.add(lineId);
      const p = parseChordPro(typeof pl === 'string' ? pl : String((isObj(pl) && pl.text) || ''), makeId);
      return { id: lineId ?? null, text: p.text, chords: p.chords };
    });
    const kind = typeof ps.kind === 'string' && KINDS.includes(ps.kind) ? (ps.kind as SectionKind) : bs ? bs.kind : 'verse';
    proposal.sections.push({ id, kind, name: String(ps.name || bs?.name || 'New section').slice(0, MAX_SECTION_NAME), lines });
  }
  const listed = Array.isArray(s.arrangement) ? (s.arrangement as unknown[]) : [];
  proposal.arrangement = listed
    .slice(0, MAX_ARRANGEMENT)
    .map((x) => (typeof x === 'string' ? ids.sec.get(x) : undefined) ?? (x == null ? undefined : refs.get(String(x))))
    .filter((id): id is ID => !!id && (!!base.sections[id] || proposal.sections.some((p) => p.id === id)));
  if (!proposal.arrangement.length) proposal.arrangement = base.arrangement.map((o) => o.sectionId).filter((id) => base.sections[id]);
  // A song section the model left out but still plays keeps its lines.
  for (const id of proposal.arrangement) {
    const bs = base.sections[id];
    if (proposal.sections.some((p) => p.id === id) || !bs) continue;
    proposal.sections.push({ id, kind: bs.kind, name: bs.name, lines: bs.lines.map((l) => ({ id: l.id, text: l.text, chords: l.chords })) });
  }
  const summary = typeof raw.summary === 'string' ? raw.summary : '';
  return { ok: true, proposal, summary };
}

const lineSig = (l: { text: string; chords: ChordAnchor[] }) =>
  `${l.text}§${l.chords
    .slice()
    .sort((a, b) => a.offset - b.offset)
    .map((c) => `${c.offset}:${c.symbol}`)
    .join(',')}`;

type RawItem = { kind: 'same' | 'edit' | 'add' | 'del'; from?: LyricLine; to?: ProposalLine };

/** Prototype `mergeRaw`: a deleted line goes after its nearest surviving earlier neighbour. */
function mergeSection(bs: Section, ps: ProposalSection): RawItem[] {
  const byId = new Map(bs.lines.map((l) => [l.id, l]));
  const items: RawItem[] = [];
  const seen = new Set<ID>();
  for (const pl of ps.lines) {
    const bl = pl.id ? byId.get(pl.id) : undefined;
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
      const idx = items.findIndex((it) => it.from?.id === prev);
      if (idx >= 0) {
        at = idx + 1;
        break;
      }
    }
    items.splice(at, 0, { kind: 'del', from: bl });
  });
  return items;
}

const META_FIELDS: MetaField[] = ['title', 'sound', 'key', 'bpm', 'instrumental'];
const baseMeta = (song: Song, f: MetaField): MetaValue => (f === 'bpm' ? song.bpm || '' : f === 'instrumental' ? !!song.instrumental : song[f] ?? '');

/** Prototype `buildReview`. */
export function buildReview(base: Song, proposal: Proposal): Review {
  const changes: Change[] = [];
  const nextId = () => `c${changes.length}`;
  const merged: Record<ID, MergedLine[]> = {};
  for (const field of META_FIELDS) {
    const from = baseMeta(base, field);
    const to = proposal[field];
    if (String(from).trim() !== String(to).trim()) changes.push({ id: nextId(), type: 'meta', field, from, to });
  }
  const baseOrder = base.arrangement.map((o) => o.sectionId);
  const nameOf = (id: ID) => proposal.sections.find((p) => p.id === id)?.name ?? base.sections[id]?.name ?? '?';
  if (baseOrder.join('|') !== proposal.arrangement.join('|')) {
    changes.push({ id: nextId(), type: 'structure', from: baseOrder.map((id) => base.sections[id]?.name ?? '?'), to: proposal.arrangement.map(nameOf) });
  }
  const order: ID[] = [];
  for (const id of [...proposal.arrangement, ...baseOrder]) if (!order.includes(id)) order.push(id);
  for (const p of proposal.sections) if (!order.includes(p.id)) order.push(p.id);
  for (const sectionId of order) {
    const bs = base.sections[sectionId];
    const ps = proposal.sections.find((p) => p.id === sectionId);
    if (!bs || !ps) continue;
    if (ps.name.trim() && ps.name !== bs.name) changes.push({ id: nextId(), type: 'rename', sectionId, from: bs.name, to: ps.name });
    merged[sectionId] = mergeSection(bs, ps).map((it) => {
      if (it.kind === 'same') return it as MergedLine;
      const changeId = nextId();
      const { kind, ...ends } = it;
      changes.push({ id: changeId, type: kind, sectionId, ...ends } as Change);
      return { ...it, changeId } as MergedLine;
    });
  }
  return { proposal, changes, merged };
}

/** Prototype `applyChanges`: only the changes whose ids are in `keptChangeIds` are applied. Returns a new song; the caller stamps `updatedAt`. */
export function applyChanges(base: Song, review: Review, keptChangeIds: Iterable<string>, makeId: IdFactory = newId): Song {
  const kept = new Set(keptChangeIds);
  const on = (changeId: string) => kept.has(changeId);
  const out: Song = { ...base };
  const sections: Record<ID, Section> = { ...base.sections };
  const fresh = (c: ChordAnchor): ChordAnchor => ({ id: makeId(), symbol: c.symbol, offset: c.offset });
  const blank = (): LyricLine => ({ id: makeId(), text: '', chords: [] });
  const newLine = (l: ProposalLine): LyricLine => ({ id: makeId(), text: l.text, chords: l.chords.map(fresh) });

  for (const c of review.changes) {
    if (!on(c.id)) continue;
    if (c.type === 'meta') {
      if (c.field === 'bpm') out.bpm = c.to === '' ? null : Number(c.to);
      else if (c.field === 'instrumental') out.instrumental = Boolean(c.to);
      else out[c.field] = String(c.to);
    }
    if (c.type === 'rename') sections[c.sectionId] = { ...(sections[c.sectionId] as Section), name: c.to };
  }

  for (const sectionId of Object.keys(review.merged)) {
    const lines: LyricLine[] = [];
    for (const it of review.merged[sectionId] as MergedLine[]) {
      if (it.kind === 'same') lines.push(it.from);
      else if (it.kind === 'edit') lines.push(on(it.changeId) ? { id: it.from.id, text: it.to.text, chords: it.to.chords.map(fresh) } : it.from);
      else if (it.kind === 'add') {
        if (on(it.changeId)) lines.push(newLine(it.to));
      } else if (!on(it.changeId)) lines.push(it.from);
    }
    sections[sectionId] = { ...(sections[sectionId] as Section), lines: lines.length ? lines : [blank()] };
  }

  const structure = review.changes.find((c) => c.type === 'structure');
  if (structure && on(structure.id)) {
    const pool = base.arrangement.slice();
    const made = new Map<ID, ID>();
    out.arrangement = review.proposal.arrangement.map((sid) => {
      let real = sid;
      if (!sections[sid]) {
        if (!made.has(sid)) {
          const ps = review.proposal.sections.find((p) => p.id === sid) as ProposalSection;
          const nid = sid.startsWith('new:') ? makeId() : sid;
          made.set(sid, nid);
          sections[nid] = { id: nid, kind: ps.kind, name: ps.name, lines: ps.lines.length ? ps.lines.map(newLine) : [blank()] };
        }
        real = made.get(sid) as ID;
      }
      const k = pool.findIndex((o) => o.sectionId === real);
      return k >= 0 ? (pool.splice(k, 1)[0] as Song['arrangement'][number]) : { id: makeId(), sectionId: real };
    });
  }
  out.sections = sections;
  return out;
}
