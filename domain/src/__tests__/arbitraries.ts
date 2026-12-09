import {
  array,
  boolean,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  option,
  record as fcRecord,
  type Arbitrary,
} from "fast-check";
import {
  charBoundaries,
  nudgeChord,
  placeChord,
  removeChord,
} from "../anchors";
import {
  addSection,
  editLineText,
  joinWithPrevious,
  repeatChorus,
  splitLineAt,
  updateLine,
} from "../song";
import type {
  ChordAnchor,
  IdFactory,
  LyricLine,
  Section,
  SectionKind,
  Song,
} from "../types";
import { counter } from "./fixtures";

/** Text pieces for lyrics. No brackets, braces or line breaks: those mean something to ChordPro. */
const PIECES = [
  "la",
  "moon",
  "river",
  "é",
  "🎵",
  "🎶",
  "👍",
  " ",
  "  ",
  "'til",
  "ça",
  "-",
  "x",
];
export const KINDS: SectionKind[] = [
  "verse",
  "chorus",
  "bridge",
  "intro",
  "outro",
  "custom",
];
const SYMBOLS = ["G", "Am", "C/E", "F#m7", "D", "Bbmaj7", "E7sus4"];

export const lyricText = array(constantFrom(...PIECES), { maxLength: 8 }).map(
  (p) => p.join(""),
);
export const chordSymbol = constantFrom(...SYMBOLS);

interface LineSpec {
  text: string;
  chords: { pos: number; symbol: string }[];
}
interface SectionSpec {
  kind: SectionKind;
  lines: LineSpec[];
}

const lineSpec: Arbitrary<LineSpec> = fcRecord({
  text: lyricText,
  chords: array(fcRecord({ pos: nat(), symbol: chordSymbol }), {
    maxLength: 4,
  }),
});
const sectionSpec: Arbitrary<SectionSpec> = fcRecord({
  kind: constantFrom(...KINDS),
  lines: array(lineSpec, { maxLength: 4 }),
});

/** One chord per letter, at a character boundary, in offset order (the shape the editor keeps). */
function makeLine(id: string, spec: LineSpec): LyricLine {
  const bounds = charBoundaries(spec.text);
  const byOffset = new Map<number, string>();
  for (const c of spec.chords) {
    const offset = bounds[c.pos % bounds.length] as number;
    if (!byOffset.has(offset)) byOffset.set(offset, c.symbol);
  }
  const chords: ChordAnchor[] = [...byOffset.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([offset, symbol], i) => ({ id: `${id}c${i}`, symbol, offset }));
  return { id, text: spec.text, chords };
}

/** A song of 1 to 4 sections of any kind; the arrangement plays 1 to 6 of them, so some are linked repeats. */
export const songArb: Arbitrary<Song> = fcRecord({
  title: lyricText,
  specs: array(sectionSpec, { minLength: 1, maxLength: 4 }),
  plays: array(nat(), { minLength: 1, maxLength: 6 }),
  key: constantFrom("", "G major", "A minor"),
  bpm: option(integer({ min: 30, max: 300 }), { nil: null }),
  // The optional fields of the Song type; each may be absent.
  sound: option(lyricText, { nil: undefined }),
  instrumental: option(boolean(), { nil: undefined }),
  profileId: constantFrom<string | null | undefined>(undefined, null, "p1", "p2"),
}).map(({ title, specs, plays, key, bpm, sound, instrumental, profileId }) => {
  const sections: Record<string, Section> = {};
  specs.forEach((s, i) => {
    const id = `s${i}`;
    sections[id] = {
      id,
      kind: s.kind,
      name: `Section ${i}`,
      lines: s.lines.map((l, j) => makeLine(`${id}l${j}`, l)),
    };
  });
  const arrangement = plays.map((p, i) => ({
    id: `o${i}`,
    sectionId: `s${p % specs.length}`,
  }));
  return {
    id: "song",
    title,
    sections,
    arrangement,
    key,
    bpm,
    ...(sound !== undefined && { sound }),
    ...(instrumental !== undefined && { instrumental }),
    ...(profileId !== undefined && { profileId }),
    updatedAt: 1,
    schemaVersion: 1,
  };
});

/** A real edit, described as data. Picks are indexes, made valid when the edit is applied. */
export type EditOp =
  | { type: "edit"; section: number; line: number; text: string }
  | { type: "split"; section: number; line: number; at: number }
  | { type: "join"; section: number; line: number }
  | { type: "addSection"; kind: SectionKind }
  | { type: "repeatChorus" }
  | {
      type: "placeChord";
      section: number;
      line: number;
      at: number;
      symbol: string;
    }
  | { type: "removeChord"; section: number; line: number; pick: number }
  | { type: "nudge"; section: number; line: number; pick: number; dir: -1 | 1 };

const idx = nat();
export const editOpArb: Arbitrary<EditOp> = oneof(
  fcRecord({
    type: constant("edit" as const),
    section: idx,
    line: idx,
    text: lyricText,
  }),
  fcRecord({
    type: constant("split" as const),
    section: idx,
    line: idx,
    at: idx,
  }),
  fcRecord({ type: constant("join" as const), section: idx, line: idx }),
  fcRecord({
    type: constant("addSection" as const),
    kind: constantFrom(...KINDS),
  }),
  constant({ type: "repeatChorus" as const }),
  fcRecord({
    type: constant("placeChord" as const),
    section: idx,
    line: idx,
    at: idx,
    symbol: chordSymbol,
  }),
  fcRecord({
    type: constant("removeChord" as const),
    section: idx,
    line: idx,
    pick: idx,
  }),
  fcRecord({
    type: constant("nudge" as const),
    section: idx,
    line: idx,
    pick: idx,
    dir: constantFrom(-1 as const, 1 as const),
  }),
);

/** Applies one edit with the domain's own functions. An edit with nothing to act on leaves the song as it is. */
export function applyEditOp(
  song: Song,
  op: EditOp,
  makeId: IdFactory = counter("n"),
): Song {
  if (op.type === "addSection") return addSection(song, op.kind, makeId).song;
  if (op.type === "repeatChorus") return repeatChorus(song, makeId).song;
  const sections = Object.values(song.sections);
  const section = sections[op.section % Math.max(1, sections.length)];
  const target = section?.lines[op.line % Math.max(1, section.lines.length)];
  if (!section || !target) return song;
  const on = (fn: (l: LyricLine) => LyricLine) =>
    updateLine(song, section.id, target.id, fn);
  switch (op.type) {
    case "edit":
      return editLineText(song, section.id, target.id, op.text, makeId).song;
    case "split":
      return splitLineAt(
        song,
        section.id,
        target.id,
        op.at % (target.text.length + 1),
        makeId,
      ).song;
    case "join":
      return joinWithPrevious(song, section.id, target.id)?.song ?? song;
    case "placeChord":
      return on(
        (l) =>
          placeChord(l, op.at % (l.text.length + 1), op.symbol, makeId).line,
      );
    case "removeChord":
      return on((l) =>
        l.chords.length
          ? removeChord(l, l.chords[op.pick % l.chords.length]!.id)
          : l,
      );
    case "nudge":
      return on((l) => {
        const chord = l.chords[op.pick % Math.max(1, l.chords.length)];
        const r = chord ? nudgeChord(l, chord.id, op.dir) : null;
        return r?.ok ? r.line : l;
      });
  }
}
