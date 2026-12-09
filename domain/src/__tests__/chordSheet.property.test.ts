import { array, assert, constantFrom, nat, property, record, type Arbitrary } from 'fast-check';
import { describe, it } from 'vitest';
import { charBoundaries } from '../anchors';
import { layoutLine } from '../chordSheet';
import type { LyricLine } from '../types';
import { chordSymbol, lyricText } from './arbitraries';

/** Spike #19: wrapping keeps every chord over its letter and never changes the lyric. */
const RUNS = 1000;
const MAX_SYMBOL = 6; // the longest symbol in the arbitraries ("Bbmaj7")

/** Long lines: many pieces, some joined without a space so a word is longer than the column count. */
const longText: Arbitrary<string> = array(
  record({ gap: constantFrom('', ' ', '  '), piece: lyricText }),
  { maxLength: 30 },
).map((xs) => xs.map((x) => x.gap + x.piece).join(''));

/** Chords at character boundaries, one per offset, end of line included (a chord after the last letter). */
const lineArb: Arbitrary<LyricLine> = record({
  text: longText,
  picks: array(record({ pos: nat(), symbol: chordSymbol }), { maxLength: 12 }),
}).map(({ text, picks }) => {
  const bounds = charBoundaries(text);
  const byOffset = new Map<number, string>();
  for (const p of picks) byOffset.set(bounds[p.pos % bounds.length] as number, p.symbol);
  const chords = [...byOffset.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([offset, symbol], i) => ({ id: `c${i}`, symbol, offset }));
  return { id: 'l', text, chords };
});

const columnsArb = nat({ max: 68 }).map((n) => n + 12); // 12..80

/** The symbols of a chord row with their columns. */
function tokens(row: string): { symbol: string; col: number }[] {
  return [...row.matchAll(/\S+/g)].map((m) => ({ symbol: m[0], col: m.index as number }));
}

describe('layoutLine (property)', () => {
  it('keeps the lyric text, in order, with only spaces dropped at the breaks', () => {
    assert(
      property(lineArb, columnsArb, (line, columns) => {
        const rows = layoutLine(line, columns);
        let cursor = 0;
        for (const r of rows) {
          const at = line.text.indexOf(r.lyric, cursor);
          if (at < 0 || line.text.slice(cursor, at).trim() !== '') return false;
          cursor = at + r.lyric.length;
        }
        return line.text.slice(cursor).trim() === '' && rows.map((r) => r.lyric).join('').replace(/ /g, '') === line.text.replace(/ /g, '');
      }),
      { numRuns: RUNS },
    );
  });

  it('puts every chord over its letter, or one space after the previous symbol', () => {
    assert(
      property(lineArb, columnsArb, (line, columns) => {
        const rows = layoutLine(line, columns);
        const all = rows.flatMap((r) => tokens(r.chords));
        if (all.map((t) => t.symbol).join() !== line.chords.map((c) => c.symbol).join()) return false;
        let cursor = 0; // where the previous piece ended in the text
        let n = 0;
        for (const r of rows) {
          let start = r.lyric ? line.text.indexOf(r.lyric, cursor) : cursor;
          // An empty later piece starts after the dropped spaces; the first piece keeps its leading spaces.
          while (!r.lyric && cursor > 0 && line.text[start] === ' ') start++;
          cursor = start + r.lyric.length;
          let prevEnd = -1;
          for (const t of tokens(r.chords)) {
            const offset = (line.chords[n++] as { offset: number }).offset;
            const want = Math.max(0, offset - start);
            const pushed = t.col !== want;
            if (t.col < want) return false; // never left of its letter
            if (pushed && t.col !== prevEnd + 1) return false; // pushed only to clear the previous symbol
            if (!pushed && offset >= start && offset < start + r.lyric.length && r.lyric[t.col] !== line.text[offset]) return false;
            prevEnd = t.col + t.symbol.length;
          }
        }
        return true;
      }),
      { numRuns: RUNS },
    );
  });

  it('keeps lyric rows within the columns; a chord row overflows only for a chord at the edge', () => {
    assert(
      property(lineArb, columnsArb, (line, columns) => {
        return layoutLine(line, columns).every((r) => {
          const n = tokens(r.chords).length;
          // The overflow is at most the last symbol past the edge, plus one space per pushed symbol.
          return r.lyric.length <= columns && r.chords.length <= Math.max(columns, r.lyric.length) + n * (MAX_SYMBOL + 1);
        });
      }),
      { numRuns: RUNS },
    );
  });

  it('never splits an emoji or other surrogate pair when it breaks a long word', () => {
    assert(
      property(lineArb, columnsArb, (line, columns) => {
        return layoutLine(line, columns).every((r) => !/[\uD800-\uDBFF]$/.test(r.lyric) && !/^[\uDC00-\uDFFF]/.test(r.lyric));
      }),
      { numRuns: RUNS },
    );
  });
});
