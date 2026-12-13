/**
 * Chord anchors: the rules that keep a chord on its letter while the line
 * around it changes. Ported from prototype/index.html: `onText` (typing and
 * paste), `onKey` (Enter splits, Backspace at the start joins), `place`,
 * `nudge`, `removeChord`, `swapChord` and `bounds`.
 *
 * Every function is pure and returns new objects; nothing is mutated.
 */
import { newId } from './ids';
import type { ChordAnchor, IdFactory, LyricLine } from './types';

/** Longest chord symbol kept (the prototype's `norm` caps it at 12). */
export const MAX_CHORD_SYMBOL = 12;

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const byOffset = (a: ChordAnchor, b: ChordAnchor) => a.offset - b.offset;

/** Moves an offset that falls inside a surrogate pair back to the pair's start. */
function snap(text: string, offset: number): number {
  const o = clamp(offset, 0, text.length);
  return o > 0 && o < text.length && isLow(text.charCodeAt(o)) && isHigh(text.charCodeAt(o - 1)) ? o - 1 : o;
}

/**
 * The offsets a chord may sit on: every code point boundary, from 0 to the
 * end of the line (the prototype's `bounds`). The end is a valid place too:
 * a chord after the last word.
 */
export function charBoundaries(text: string): number[] {
  const out = [0];
  let o = 0;
  for (const ch of text) {
    o += ch.length;
    out.push(o);
  }
  return out;
}

/** Code points that only change the character before them: combining marks, variation selectors, skin tones, a joiner. */
const JOINS_BEFORE = /^(?:\p{M}|\u200D|[\u{1F3FB}-\u{1F3FF}])/u;

/**
 * The offsets a tap can land on: every code point boundary (`charBoundaries`)
 * except those inside a visible character, so a tap on a heart with a variation
 * selector, or on a joined emoji, lands on its start, never between its parts.
 * The end of the line is always one.
 */
export function tapStops(text: string): number[] {
  return charBoundaries(text).filter((o) => o === 0 || o === text.length || !(JOINS_BEFORE.test(text.slice(o, o + 2)) || text[o - 1] === '\u200D'));
}

/**
 * Where a nudge lands: the next tap stop left (-1) or right (1) of `offset`,
 * so a chord never ends up where no tap could select it. `undefined` at either
 * end of the line.
 */
export function nudgeTarget(text: string, offset: number, dir: -1 | 1): number | undefined {
  const stops = tapStops(text);
  return dir > 0 ? stops.find((o) => o > offset) : stops.filter((o) => o < offset).pop();
}

/** Cleans a chord symbol: trimmed, no square brackets, at most 12 characters. */
export function cleanSymbol(symbol: string): string {
  return symbol.replace(/[[\]]/g, '').trim().slice(0, MAX_CHORD_SYMBOL);
}

/**
 * Re-anchors chords after the line's text changed from `before` to `after`
 * in one edit (typing, deleting, replacing a selection, pasting).
 *
 * The edit is found by the longest common prefix and suffix. Then:
 * - a chord at or after the end of the changed range moves with its letter,
 *   so text typed at a chord's offset lands before the letter and pushes the
 *   chord along with it;
 * - a chord inside a deleted range stays at the cut.
 * If that leaves two chords on one letter, the one that moved with its letter
 * wins (`oneChordPerLetter`); Undo brings the other back.
 */
export function retargetChords(before: string, after: string, chords: ChordAnchor[]): ChordAnchor[] {
  if (before === after) return chords;
  let p = 0;
  while (p < before.length && p < after.length && before[p] === after[p]) p++;
  let s = 0;
  while (s < before.length - p && s < after.length - p && before[before.length - 1 - s] === after[after.length - 1 - s]) s++;
  // Never split a surrogate pair: widen the changed range to whole code points.
  if (p > 0 && isHigh(before.charCodeAt(p - 1))) p--;
  if (s > 0 && isLow(before.charCodeAt(before.length - s)) && isHigh(before.charCodeAt(before.length - s - 1))) s--;
  const deleted = before.length - p - s;
  const delta = after.length - p - s - deleted;
  return oneChordPerLetter(
    chords
      .slice()
      .sort(byOffset)
      .map((c) => {
        let f = c.offset;
        if (f >= p + deleted) f += delta;
        else if (f > p) f = p;
        return f === c.offset ? c : { ...c, offset: snap(after, f) };
      }),
  );
}

/**
 * One chord per letter. When an edit lands two chords on one offset, the one
 * that came later in the list wins (callers pass chords in their order before
 * the edit): after a delete that is the
 * chord whose letter survived (the others collapsed onto it), and after a join
 * it is the second line's chord on its first letter, not the first line's
 * chord after its last letter. Order is kept otherwise, and an array with no
 * clashes comes back as it was.
 */
export function oneChordPerLetter(chords: ChordAnchor[]): ChordAnchor[] {
  const last = new Map<number, number>();
  chords.forEach((c, i) => last.set(c.offset, i));
  return last.size === chords.length ? chords : chords.filter((c, i) => last.get(c.offset) === i);
}

/** Splits text on any line break (\n, \r\n or \r), returning each part's start offset. */
function splitBreaks(text: string): { text: string; start: number; end: number }[] {
  const parts: { text: string; start: number; end: number }[] = [];
  const re = /\r\n|\r|\n/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    parts.push({ text: text.slice(start, m.index), start, end: m.index });
    start = m.index + m[0].length;
  }
  parts.push({ text: text.slice(start), start, end: text.length });
  return parts;
}

/**
 * Applies a new text to a line, as a text field reports it after any edit.
 * Chords are re-anchored with `retargetChords`. If the new text holds line
 * breaks (pasted lines from Notes, say), the result is several lines: the
 * first keeps the line's id, each part keeps the chords that fall within it,
 * and a chord sitting on a break stays at the end of the line before it.
 */
export function setLineText(line: LyricLine, text: string, makeId: IdFactory = newId): LyricLine[] {
  const chords = retargetChords(line.text, text, line.chords);
  if (!/[\r\n]/.test(text)) return [{ ...line, text, chords }];
  let left = chords;
  return splitBreaks(text).map((part, i) => {
    const mine = left.filter((c) => c.offset <= part.end);
    left = left.filter((c) => c.offset > part.end);
    return {
      id: i === 0 ? line.id : makeId(),
      text: part.text,
      chords: mine.map((c) => ({ ...c, offset: clamp(c.offset - part.start, 0, part.text.length) })),
    };
  });
}

/**
 * Enter at `at`: the text after the cursor and the chords on it move to a new
 * line. Enter at the very end keeps every chord on the first line, including
 * one placed after the last letter.
 */
export function splitLine(line: LyricLine, at: number, makeId: IdFactory = newId): [LyricLine, LyricLine] {
  const c = snap(line.text, at);
  const atEnd = c >= line.text.length;
  const first: LyricLine = { ...line, text: line.text.slice(0, c), chords: atEnd ? line.chords : line.chords.filter((h) => h.offset < c) };
  const second: LyricLine = {
    id: makeId(),
    text: line.text.slice(c),
    chords: atEnd ? [] : line.chords.filter((h) => h.offset >= c).map((h) => ({ ...h, offset: h.offset - c })),
  };
  return [first, second];
}

/**
 * Backspace at the start of a line: it joins the line before it. The joined
 * line keeps the first line's id, and the second line's chords shift by the
 * first line's length. A chord after the first line's last letter gives way to
 * a chord on the second line's first letter.
 */
export function joinLines(first: LyricLine, second: LyricLine): LyricLine {
  const n = first.text.length;
  return {
    ...first,
    text: first.text + second.text,
    chords: oneChordPerLetter(first.chords.concat(second.chords.map((h) => ({ ...h, offset: h.offset + n })))).sort(byOffset),
  };
}

/**
 * Places a chord at an offset. A chord already at that offset is replaced
 * (one chord per letter). Returns the line unchanged for an empty symbol.
 */
export function placeChord(line: LyricLine, offset: number, symbol: string, makeId: IdFactory = newId): { line: LyricLine; chordId: string | null } {
  const sym = cleanSymbol(symbol);
  if (!sym) return { line, chordId: null };
  const at = snap(line.text, offset);
  const id = makeId();
  const chords = line.chords.filter((h) => h.offset !== at).concat([{ id, symbol: sym, offset: at }]).sort(byOffset);
  return { line: { ...line, chords }, chordId: id };
}

/** Swap: changes a chord's symbol and keeps its place and id. */
export function changeChordSymbol(line: LyricLine, chordId: string, symbol: string): LyricLine {
  const sym = cleanSymbol(symbol);
  if (!sym || !line.chords.some((h) => h.id === chordId)) return line;
  return { ...line, chords: line.chords.map((h) => (h.id === chordId ? { ...h, symbol: sym } : h)) };
}

export function removeChord(line: LyricLine, chordId: string): LyricLine {
  return { ...line, chords: line.chords.filter((h) => h.id !== chordId) };
}

export type NudgeResult = { ok: true; line: LyricLine } | { ok: false; reason: 'missing' | 'edge' | 'occupied' };

/**
 * Nudges a chord one character left (-1) or right (+1). It refuses at either
 * end of the line, and when another chord already sits on the target letter
 * (the prototype says "Another chord is already there").
 */
export function nudgeChord(line: LyricLine, chordId: string, dir: -1 | 1): NudgeResult {
  const chord = line.chords.find((h) => h.id === chordId);
  if (!chord) return { ok: false, reason: 'missing' };
  const to = nudgeTarget(line.text, chord.offset, dir);
  if (to === undefined) return { ok: false, reason: 'edge' };
  if (line.chords.some((h) => h.id !== chordId && h.offset === to)) return { ok: false, reason: 'occupied' };
  return { ok: true, line: { ...line, chords: line.chords.map((h) => (h.id === chordId ? { ...h, offset: to } : h)).sort(byOffset) } };
}

/** A line with no words and no chords. */
export function isBlankLine(line: LyricLine): boolean {
  return !line.text.trim() && !line.chords.length;
}
