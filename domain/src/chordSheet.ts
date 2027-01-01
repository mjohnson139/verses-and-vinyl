/**
 * The chord sheet: sections in play order, each line as a chord row over a
 * lyric row in monospace. Shared by the print page and (later) Google Docs.
 */
import { isBlankLine } from './anchors';
import { barsToText } from './chart';
import { displayTitle } from './song';
import type { LyricLine, Song } from './types';

/** Monospace rows: `chords[i]` sits over `lyric[i]`. */
export interface SheetRow {
  chords: string;
  lyric: string;
}
export interface SheetSection {
  name: string;
  rows: SheetRow[];
}
export interface ChordSheet {
  title: string;
  key?: string;
  bpm?: number | null;
  sections: SheetSection[];
}

/** Puts each symbol at its offset; a symbol that would touch the previous one moves right to one space after it. */
function chordRow(chords: { symbol: string; offset: number }[]): string {
  let row = '';
  for (const c of chords) {
    const col = Math.max(c.offset, row.length ? row.length + 1 : 0);
    row = row.padEnd(col, ' ') + c.symbol;
  }
  return row;
}

/** Where a word longer than `columns` breaks: never between the two halves of an emoji (a surrogate pair). */
function breakInsideWord(text: string, start: number, columns: number): number {
  const end = start + columns;
  const splitsPair = /[\uD800-\uDBFF]/.test(text[end - 1] ?? '') && /[\uDC00-\uDFFF]/.test(text[end] ?? '');
  if (!splitsPair) return end;
  return end - 1 > start ? end - 1 : end + 1; // one column wide: take the whole pair
}

/** The raw ranges of `text` after wrapping: [start of range, display start (leading spaces dropped), end]. */
function wrapRanges(text: string, columns: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  let raw = 0;
  let start = 0;
  while (text.length - start > columns) {
    const space = text.lastIndexOf(' ', start + columns);
    const end = space > start ? space : breakInsideWord(text, start, columns);
    out.push([raw, start, end]);
    raw = end;
    start = end;
    while (text[start] === ' ') start++;
  }
  out.push([raw, start, text.length]);
  return out;
}

/**
 * One lyric line with its chords as rows, wrapped at `columns` (default: no wrap).
 * - Each chord symbol starts at its offset in the chord row. If it would
 *   overlap the previous symbol, it moves right to one space after it. The
 *   lyric text never changes. A chord at or past the end sits after the end.
 * - Wrap: break at the last space at or before `columns`; a word longer than
 *   `columns` breaks inside the word (never inside an emoji). A chord goes with the piece that holds
 *   its offset (a chord exactly at a break goes to the next piece), and its
 *   offset is re-based. A continuation piece loses its leading spaces; a chord
 *   on a dropped space moves to offset 0. Trailing spaces are trimmed on both
 *   rows. A row with no chords has `chords: ''`.
 * - A line with no text but with chords gives one row with an empty lyric.
 */
export function layoutLine(line: LyricLine, columns = Infinity): SheetRow[] {
  const sorted = line.chords.slice().sort((a, b) => a.offset - b.offset);
  const ranges = wrapRanges(line.text, Math.max(1, columns));
  return ranges.map(([raw, start, end], i) => {
    const last = i === ranges.length - 1;
    const mine = sorted
      .filter((c) => c.offset >= raw && (last || c.offset < end))
      .map((c) => ({ symbol: c.symbol, offset: Math.max(0, c.offset - start) }));
    return { chords: chordRow(mine).trimEnd(), lyric: line.text.slice(start, end).trimEnd() };
  });
}

/**
 * Sections in play order (repeats written out), like `toChordPro`: trailing
 * blank lines are dropped, empty sections are left out, and blank lines
 * inside a section stay as an empty row. `columns` wraps long lines.
 */
export function chordSheet(song: Song, options: { columns?: number } = {}): ChordSheet {
  const sections = playedSections(song).map((s) => ({
    name: s.name,
    rows: s.lines.flatMap((l) => layoutLine(l, options.columns)),
  }));
  return { title: displayTitle(song), key: song.key, bpm: song.bpm, sections };
}

/** Sections in play order with trailing blank lines dropped; empty sections are left out. */
export function playedSections(song: Song): { name: string; lines: LyricLine[] }[] {
  const out: { name: string; lines: LyricLine[] }[] = [];
  for (const o of song.arrangement) {
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.slice();
    while (lines.length && isBlankLine(lines[lines.length - 1] as LyricLine)) lines.pop();
    // A section with bars and no words, such as an instrumental break, shows its bars.
    const shown = lines.length ? lines : barsToText(sec.bars).split('\n').filter(Boolean).map((text, i) => ({ id: `${sec.id}-bar${i}`, text, chords: [] }));
    if (shown.length) out.push({ name: sec.name, lines: shown });
  }
  return out;
}
