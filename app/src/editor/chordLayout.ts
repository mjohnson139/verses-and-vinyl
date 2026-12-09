/**
 * Where a chord sits over a lyric line that wraps, and which letter a tap in
 * Chords mode lands on. Pure: no React, no platform.
 *
 * React Native has no DOM to ask where a letter is (the prototype's `mirHTML`
 * reads it from a hidden mirror). Instead the line is drawn a second time as a
 * `Text` with the same style and width as the editable field, and that
 * `Text`'s `onTextLayout` says where each visual line starts and where its
 * baseline is. The x of a chord inside its visual line comes from a second,
 * hidden `Text` that never wraps: one row per chord, holding the part of the
 * visual line before the chord (`measureRows`). Decided in #33
 * (`docs/solutions/spikes/chords-over-wrapped-lyrics.md`).
 */
import { charBoundaries } from '@verses-and-vinyl/domain';
import type { ChordAnchor } from '@verses-and-vinyl/domain';

/** One visual line, as `onTextLayout` reports it on iOS and Android (and the web stand-in does). */
export interface TextLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Distance from the line's top (`y`) to its baseline. */
  ascender: number;
  capHeight: number;
}

/**
 * Ends every measured row, and is measured alone as the last row. Android's
 * line width leaves out trailing spaces (`Layout.getLineWidth`), so a row that
 * ends in a space would measure short; with a sentinel after it, the space
 * counts, and the sentinel's own width is taken off again.
 */
export const SENTINEL = '|';

/** Where a chord's pill goes: `x` is the left edge of its letter, `baseline` the letters' baseline, both in the line's own box. */
export interface ChordSpot {
  id: string;
  symbol: string;
  offset: number;
  /** Which visual line of the wrapped lyric line. */
  line: number;
  x: number;
  baseline: number;
  capHeight: number;
}

const byOffset = (a: ChordAnchor, b: ChordAnchor) => a.offset - b.offset || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The chords in the order `measureRows` and `placeChords` both use. */
export function sortedChords(chords: readonly ChordAnchor[]): ChordAnchor[] {
  return chords.slice().sort(byOffset);
}

/**
 * The UTF-16 offset where each visual line starts, from the line texts
 * `onTextLayout` reported. They should add up to `text`; if a platform ever
 * trims or reports something else, each line is looked for from where the
 * last one ended, and a line that can't be found starts there.
 */
export function lineStarts(text: string, lines: readonly { text: string }[]): number[] {
  const starts: number[] = [];
  let at = 0;
  for (const [i, line] of lines.entries()) {
    if (i === 0) {
      starts.push(0);
    } else {
      const found = line.text ? text.indexOf(line.text, at) : -1;
      starts.push(found >= at ? found : at);
    }
    at = Math.min(text.length, starts[i]! + line.text.length);
  }
  return starts.length ? starts : [0];
}

/** The visual line an offset falls on: a letter that starts a wrapped line belongs to that line; the end of the text to the last. */
export function lineIndexAt(starts: readonly number[], offset: number): number {
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1]! <= offset) i++;
  return i;
}

/**
 * The text of the hidden measuring `Text`: one row per offset, holding the
 * offset's visual line up to it plus the sentinel, then a last row with the
 * sentinel alone. Rows are joined by `\n`. Lyrics mode measures the chord
 * offsets; Chords mode measures every letter boundary (`charBoundaries`), so a
 * tap can be turned into an offset.
 */
export function measureRows(text: string, starts: readonly number[], offsets: readonly number[]): string {
  const rows = offsets.map((o) => {
    const offset = clampOffset(text, o);
    const from = starts[lineIndexAt(starts, offset)] ?? 0;
    return text.slice(from, offset) + SENTINEL;
  });
  rows.push(SENTINEL);
  return rows.join('\n');
}

const clampOffset = (text: string, o: number) => Math.max(0, Math.min(text.length, o));

/** The offsets Lyrics mode measures: one per chord, in `sortedChords` order. */
export function chordOffsets(chords: readonly ChordAnchor[]): number[] {
  return sortedChords(chords).map((c) => c.offset);
}

/**
 * The x of each measured offset inside its visual line, from the widths
 * `onTextLayout` reported for the measuring rows. `null` when the widths are
 * not for these offsets (a stale measurement), so the caller waits.
 */
export function offsetXs(offsets: readonly number[], rowWidths: readonly number[]): Map<number, number> | null {
  if (rowWidths.length !== offsets.length + 1) return null;
  const sentinel = rowWidths[offsets.length]!;
  const xs = new Map<number, number>();
  offsets.forEach((o, i) => xs.set(o, Math.max(0, rowWidths[i]! - sentinel)));
  return xs;
}

/**
 * Where each chord goes, from the wrapped line's layout and the measured x of
 * each offset. `null` while a chord's offset has not been measured yet, so the
 * caller keeps the last good spots.
 */
export function placeChords(
  text: string,
  lines: readonly TextLine[],
  chords: readonly ChordAnchor[],
  xs: ReadonlyMap<number, number>,
): ChordSpot[] | null {
  if (!lines.length) return null;
  const starts = lineStarts(text, lines);
  const spots: ChordSpot[] = [];
  for (const c of sortedChords(chords)) {
    const x = xs.get(c.offset);
    if (x === undefined) return null;
    const index = lineIndexAt(starts, clampOffset(text, c.offset));
    const line = lines[index]!;
    spots.push({ id: c.id, symbol: c.symbol, offset: c.offset, line: index, x: line.x + x, baseline: line.y + line.ascender, capHeight: line.capHeight });
  }
  return spots;
}

/**
 * Chords mode: the offset a tap at (`x`, `y`) places a chord on, in the line's
 * own box. The letter under the finger, found from the measured x of every
 * letter boundary on that visual line; left of the first letter is the first
 * letter; right of the last letter of a wrapped line is that letter; right of
 * the very last letter is the end of the line (a chord after the last word).
 * `null` if a boundary on that line has not been measured yet.
 */
export function offsetAtPoint(text: string, lines: readonly TextLine[], xs: ReadonlyMap<number, number>, x: number, y: number): number | null {
  if (!lines.length) return null;
  const starts = lineStarts(text, lines);
  let index = lines.findIndex((l) => y < l.y + l.height);
  if (index < 0) index = lines.length - 1;
  const line = lines[index]!;
  const last = index === lines.length - 1;
  const end = last ? text.length : starts[index + 1]!;
  const bounds = tapStops(text).filter((o) => o >= starts[index]! && o <= end);
  let hit: number = bounds[0] ?? 0;
  for (const o of bounds) {
    if (o === end && !last) break;
    const left = xs.get(o);
    if (left === undefined) return null;
    if (line.x + left <= x) hit = o;
    else break;
  }
  return hit;
}

/** Code points that only change the character before them: combining marks, variation selectors, skin tones, a joiner. */
const JOINS_BEFORE = /^(?:\p{M}|\u200D|[\u{1F3FB}-\u{1F3FF}])/u;

/**
 * The offsets a tap can land on: every code point boundary (`charBoundaries`)
 * except those inside a visible character, so a tap on ❤️ (a heart and a
 * variation selector) or on a joined emoji lands on its start, never between
 * its parts. The end of the line is always one.
 */
export function tapStops(text: string): number[] {
  return charBoundaries(text).filter((o) => o === 0 || o === text.length || !(JOINS_BEFORE.test(text.slice(o, o + 2)) || text[o - 1] === '\u200D'));
}

/**
 * The layout to use for a line: what `onTextLayout` reported, or, for an
 * empty line (iOS and Android may report no lines at all), one empty visual
 * line built from the type, so a chord after nothing can still be placed and
 * tapped. `null` if the reported lines are not for this text (a late event
 * for the text before an edit): their texts must add up to it, ignoring
 * spaces a platform may trim at a break.
 */
export function usableLines(text: string, reported: readonly TextLine[], empty: TextLine): TextLine[] | null {
  if (!reported.length) return text ? null : [empty];
  const squash = (t: string) => t.replace(/\s+/gu, '');
  return squash(reported.map((l) => l.text).join('')) === squash(text) ? reported.slice() : null;
}

/** One tappable letter in Chords mode. */
export interface Cell {
  ch: string;
  /** The chord offset a tap on this letter places (its first UTF-16 unit). */
  offset: number;
  space: boolean;
}

/** The letters of a line as Chords mode taps them: one per code point, so a tap never lands inside an emoji (`charBoundaries`). */
export function cells(text: string): Cell[] {
  const bounds = charBoundaries(text);
  const out: Cell[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const ch = text.slice(bounds[i], bounds[i + 1]);
    out.push({ ch, offset: bounds[i]!, space: /^\s$/u.test(ch) });
  }
  return out;
}

/** The highlight behind a letter: a box in the line's own box (like `ChordSpot`). */
export interface LetterBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Narrowest highlight: a space at a wrap measures nothing, and the end of the line has no letter. */
export const MIN_LETTER_WIDTH = 8;

/**
 * Where the pink highlight goes for the letter at `offset` (the prototype's
 * `.ch.tgt`): from the letter's measured x to the next tappable letter on the
 * same visual line, or to the end of that line. The end of the text gets a
 * minimum-width box after the last letter. `null` while the letter has not
 * been measured.
 */
export function letterBox(text: string, lines: readonly TextLine[], xs: ReadonlyMap<number, number>, offset: number): LetterBox | null {
  if (!lines.length) return null;
  const at = clampOffset(text, offset);
  const left = xs.get(at);
  if (left === undefined) return null;
  const starts = lineStarts(text, lines);
  const index = lineIndexAt(starts, at);
  const line = lines[index]!;
  const lineEnd = index === lines.length - 1 ? text.length : starts[index + 1]!;
  const next = tapStops(text).find((o) => o > at);
  const nextX = next !== undefined && next < lineEnd ? xs.get(next) : undefined;
  const x = line.x + left;
  const right = nextX !== undefined ? line.x + nextX : line.x + line.width;
  return { left: x, top: line.y, width: Math.max(MIN_LETTER_WIDTH, right - x), height: line.height };
}

/** A chord pill's width, estimated from its symbol: 7 pt of padding each side and about 8.5 pt a character at 13 pt bold. */
export function pillWidth(symbol: string): number {
  return 14 + symbol.length * 8.5;
}

/** The least space between two pills on the same visual line. */
export const PILL_SPACE = 3;

/**
 * Chords on letters close together would draw their pills on top of each
 * other (owner, 2026-12-06: a "[ C" pill half under another). On each visual
 * line, a pill that would touch the one before it moves right just enough to
 * clear it. A pill with room stays over its letter.
 */
export function spreadSpots(spots: readonly ChordSpot[], widthOf: (symbol: string) => number = pillWidth): ChordSpot[] {
  const out: ChordSpot[] = [];
  for (const s of spots) {
    const prev = out[out.length - 1];
    if (prev && prev.line === s.line) {
      const min = prev.x + widthOf(prev.symbol) + PILL_SPACE;
      out.push(s.x < min ? { ...s, x: min } : s);
    } else {
      out.push(s);
    }
  }
  return out;
}
