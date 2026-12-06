import type { ChordAnchor } from '@verses-and-vinyl/domain';
import {
  PILL_SPACE,
  SENTINEL,
  pillWidth,
  spreadSpots,
  cells,
  chordOffsets,
  lineIndexAt,
  letterBox,
  lineStarts,
  measureRows,
  offsetAtPoint,
  offsetXs,
  placeChords,
  tapStops,
  usableLines,
} from '../chordLayout';
import type { TextLine } from '../chordLayout';

const chord = (id: string, offset: number, symbol = 'C'): ChordAnchor => ({ id, symbol, offset });
const line = (text: string, y: number, x = 0): TextLine => ({ text, x, y, width: text.length * 10, height: 60, ascender: 40, capHeight: 12 });

describe('lineStarts', () => {
  it('adds up the visual lines', () => {
    expect(lineStarts('hello world again', [{ text: 'hello ' }, { text: 'world ' }, { text: 'again' }])).toEqual([0, 6, 12]);
  });
  it('is [0] for one line or none', () => {
    expect(lineStarts('hi', [{ text: 'hi' }])).toEqual([0]);
    expect(lineStarts('hi', [])).toEqual([0]);
  });
  it('counts UTF-16 units of emoji', () => {
    expect(lineStarts('I ❤️ 🎸 you', [{ text: 'I ❤️ ' }, { text: '🎸 you' }])).toEqual([0, 5]);
  });
  it('finds a line when a platform trims the space before it', () => {
    expect(lineStarts('hello world', [{ text: 'hello' }, { text: 'world' }])).toEqual([0, 6]);
  });
  it('starts a line it cannot find where the last one ended', () => {
    expect(lineStarts('hello world', [{ text: 'hello ' }, { text: 'xyz' }])).toEqual([0, 6]);
  });
});

describe('lineIndexAt', () => {
  it('puts a letter that starts a wrapped line on that line, and the end on the last', () => {
    expect(lineIndexAt([0, 6, 12], 0)).toBe(0);
    expect(lineIndexAt([0, 6, 12], 5)).toBe(0);
    expect(lineIndexAt([0, 6, 12], 6)).toBe(1);
    expect(lineIndexAt([0, 6, 12], 17)).toBe(2);
  });
});

describe('measureRows', () => {
  it('measures each offset from the start of its visual line, then the sentinel alone', () => {
    expect(measureRows('hello world', [0, 6], [0, 2, 6, 8, 11])).toBe('|\nhe|\n|\nwo|\nworld|\n|');
  });
  it('keeps a trailing space before the sentinel', () => {
    expect(measureRows('hello world', [0], [6])).toBe(`hello ${SENTINEL}\n${SENTINEL}`);
  });
  it('clamps offsets outside the line', () => {
    expect(measureRows('abc', [0], [-2, 9])).toBe('|\nabc|\n|');
  });
});

describe('chordOffsets', () => {
  it('sorts by offset, then id, without touching the input', () => {
    const chords = [chord('b', 4), chord('z', 1), chord('a', 4)];
    expect(chordOffsets(chords)).toEqual([1, 4, 4]);
    expect(chords.map((c) => c.id)).toEqual(['b', 'z', 'a']);
  });
});

describe('offsetXs', () => {
  it('takes the sentinel width off every row', () => {
    expect([...offsetXs([0, 3], [4, 34, 4])!]).toEqual([
      [0, 0],
      [3, 30],
    ]);
  });
  it('is null when the widths are for other rows', () => {
    expect(offsetXs([0, 3], [4, 34])).toBeNull();
  });
  it('is never negative', () => {
    expect(offsetXs([0], [3, 4])!.get(0)).toBe(0);
  });
});

describe('placeChords', () => {
  const lines = [line('hello ', 0, 2), line('world', 60, 2)];
  const xs = new Map([
    [1, 10],
    [7, 10],
  ]);
  it('puts a chord on a wrapped line on that line, over its letter, by the baseline', () => {
    expect(placeChords('hello world', lines, [chord('w', 7, 'G'), chord('h', 1)], xs)).toEqual([
      { id: 'h', symbol: 'C', offset: 1, line: 0, x: 12, baseline: 40, capHeight: 12 },
      { id: 'w', symbol: 'G', offset: 7, line: 1, x: 12, baseline: 100, capHeight: 12 },
    ]);
  });
  it('waits while a chord is not measured, or there is no layout', () => {
    expect(placeChords('hello world', lines, [chord('x', 3)], xs)).toBeNull();
    expect(placeChords('hello world', [], [], xs)).toBeNull();
  });
});

describe('offsetAtPoint', () => {
  const text = 'hello world';
  const lines = [line('hello ', 0), line('world', 60)];
  // 10 px a letter: offsets 0..5 on line 0, 6..11 on line 1.
  const xs = new Map<number, number>();
  for (let o = 0; o <= 11; o++) xs.set(o, o < 6 ? o * 10 : (o - 6) * 10);
  const tap = (x: number, y: number) => offsetAtPoint(text, lines, xs, x, y);

  it('finds the letter under the finger', () => {
    expect(tap(25, 30)).toBe(2);
    expect(tap(0, 10)).toBe(0);
    expect(tap(15, 90)).toBe(7);
  });
  it('takes the first letter for a tap left of it', () => {
    expect(tap(-5, 90)).toBe(6);
  });
  it('takes the end of the line right of the very last letter', () => {
    expect(tap(55, 90)).toBe(11);
  });
  it('takes the last letter of a wrapped line right of it, not the next line', () => {
    expect(tap(300, 30)).toBe(5);
  });
  it('takes the last line below the text', () => {
    expect(tap(15, 500)).toBe(7);
  });
  it('waits while a boundary is not measured', () => {
    const partial = new Map(xs);
    partial.delete(1);
    expect(offsetAtPoint(text, lines, partial, 25, 30)).toBeNull();
  });
  it('never lands inside an emoji', () => {
    const t = 'I ❤️ 🎸 x';
    const l = [line(t, 0)];
    const all = new Map<number, number>();
    for (let o = 0; o <= t.length; o++) all.set(o, o * 10);
    const hits = new Set<number>();
    for (let x = 0; x < 120; x += 3) hits.add(offsetAtPoint(t, l, all, x, 30)!);
    expect([...hits].sort((a, b) => a - b)).toEqual([0, 1, 2, 4, 5, 7, 8, 9]);
  });
});

describe('tapStops', () => {
  it('skips the parts of a character', () => {
    expect(tapStops('a❤️b')).toEqual([0, 1, 3, 4]);
    expect(tapStops('éx')).toEqual([0, 2, 3]);
    expect(tapStops('👍🏽!')).toEqual([0, 4, 5]);
    expect(tapStops('👩‍🎤')).toEqual([0, 5]);
  });
});

describe('cells', () => {
  it('is one cell per code point, with UTF-16 offsets', () => {
    expect(cells('a😀 b')).toEqual([
      { ch: 'a', offset: 0, space: false },
      { ch: '😀', offset: 1, space: false },
      { ch: ' ', offset: 3, space: true },
      { ch: 'b', offset: 4, space: false },
    ]);
  });
});

describe('usableLines', () => {
  const empty: TextLine = { text: '', x: 0, y: 0, width: 0, height: 60, ascender: 36, capHeight: 12 };
  it('stands in one empty line for an empty text with no layout', () => {
    expect(usableLines('', [], empty)).toEqual([empty]);
  });
  it('waits when a non-empty text has no layout yet', () => {
    expect(usableLines('hi', [], empty)).toBeNull();
  });
  it('drops a late layout for the text before an edit', () => {
    expect(usableLines('hello world', [line('hello ', 0), line('word', 60)], empty)).toBeNull();
  });
  it('keeps a layout whose lines add up to the text, even with a trimmed space at a break', () => {
    expect(usableLines('hello world', [line('hello', 0), line('world', 60)], empty)).toHaveLength(2);
  });
  it('lets an empty line be tapped and hold a chord', () => {
    const xs = new Map([[0, 0]]);
    expect(offsetAtPoint('', [empty], xs, 50, 30)).toBe(0);
    expect(placeChords('', [empty], [chord('e', 0)], xs)).toHaveLength(1);
  });
});

describe('letterBox', () => {
  const lines = [line('hello ', 0), line('world', 60)];
  const text = 'hello world';
  // Ten pixels a letter; a wrapped line starts again at 0.
  const xs = new Map<number, number>([...Array.from({ length: 6 }, (_, i) => [i, i * 10] as [number, number]), ...Array.from({ length: 6 }, (_, i) => [6 + i, i * 10] as [number, number])]);
  it('spans from the letter to the next letter', () => {
    expect(letterBox(text, lines, xs, 2)).toEqual({ left: 20, top: 0, width: 10, height: 60 });
  });
  it('sits on the wrapped line for the first letter of it', () => {
    expect(letterBox(text, lines, xs, 6)).toEqual({ left: 0, top: 60, width: 10, height: 60 });
  });
  it('runs to the end of the visual line for its last letter', () => {
    expect(letterBox(text, lines, xs, 5)).toEqual({ left: 50, top: 0, width: 10, height: 60 });
  });
  it('gives the end of the text a minimum-width box', () => {
    expect(letterBox(text, lines, xs, 11)).toEqual({ left: 50, top: 60, width: 8, height: 60 });
  });
  it('is null while the letter is unmeasured or there is no layout', () => {
    expect(letterBox(text, lines, new Map(), 2)).toBeNull();
    expect(letterBox(text, [], xs, 2)).toBeNull();
  });
  it('steps over an emoji as one letter', () => {
    const t = 'a❤️b';
    const m = new Map<number, number>([[0, 0], [1, 10], [3, 30], [4, 40]]);
    expect(letterBox(t, [line(t, 0)], m, 1)).toEqual({ left: 10, top: 0, width: 20, height: 60 });
  });
});

describe('spreadSpots', () => {
  const spot = (id: string, x: number, line = 0, symbol = 'C') => ({ id, symbol, offset: 0, line, x, baseline: 20, capHeight: 12 });
  const width = () => 20;

  it('leaves pills with room over their letters', () => {
    const spots = [spot('a', 0), spot('b', 40)];
    expect(spreadSpots(spots, width)).toEqual(spots);
  });

  it('moves a pill right until it clears the one before it', () => {
    const out = spreadSpots([spot('a', 0), spot('b', 9), spot('c', 18)], width);
    expect(out.map((s) => s.x)).toEqual([0, 20 + PILL_SPACE, 2 * (20 + PILL_SPACE)]);
  });

  it('never moves a pill on another visual line', () => {
    const out = spreadSpots([spot('a', 0, 0), spot('b', 5, 1)], width);
    expect(out.map((s) => s.x)).toEqual([0, 5]);
  });

  it('no two pills on a line overlap, for any symbols', () => {
    const symbols = ['C', 'Am7', 'F#m7b5', 'G', 'Dsus4'];
    const spots = symbols.map((sym, i) => spot(String(i), i * 4, 0, sym));
    const out = spreadSpots(spots);
    for (let i = 1; i < out.length; i++) {
      expect(out[i]!.x).toBeGreaterThanOrEqual(out[i - 1]!.x + pillWidth(out[i - 1]!.symbol) + PILL_SPACE);
    }
  });
});
