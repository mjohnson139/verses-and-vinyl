import type { IdFactory, LyricLine, Song } from '@verses-and-vinyl/domain';
import { backspace, cutToLimit, enter, typeText, typedBreakAt, withEditableLines } from '../lineEdit';

function counter(prefix = 'n'): IdFactory {
  let n = 0;
  return () => `${prefix}${++n}`;
}

const G = { id: 'c1', symbol: 'G', offset: 0 };
const D = { id: 'c2', symbol: 'D', offset: 6 };
const END = { id: 'c3', symbol: 'Em', offset: 11 };

/** One verse: "hello world" (G on h, D on w, Em after the last letter), then "second". */
function song(): Song {
  const lines: LyricLine[] = [
    { id: 'a', text: 'hello world', chords: [G, D, END] },
    { id: 'b', text: 'second', chords: [{ id: 'c4', symbol: 'C', offset: 2 }] },
  ];
  return {
    id: 's',
    title: '',
    sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines } },
    arrangement: [{ id: 'o', sectionId: 'v' }],
    updatedAt: 0,
    schemaVersion: 1,
  };
}

const lines = (s: Song) => s.sections.v!.lines;
const texts = (s: Song) => lines(s).map((l) => l.text);
const chords = (l: LyricLine) => l.chords.map((c) => `${c.symbol}@${c.offset}`);

describe('typedBreakAt', () => {
  it('finds a single typed break', () => {
    expect(typedBreakAt('hello world', 'hello\n world')).toBe(5);
    expect(typedBreakAt('abc', '\nabc')).toBe(0);
    expect(typedBreakAt('abc', 'abc\n')).toBe(3);
    expect(typedBreakAt('', '\n')).toBe(0);
    expect(typedBreakAt('abc', 'ab\r\nc')).toBe(2);
  });

  it('is null for a paste or an edit that changed more than a break', () => {
    expect(typedBreakAt('abc', 'abc')).toBeNull();
    expect(typedBreakAt('abc', 'a\nb\nc')).toBeNull();
    expect(typedBreakAt('abc', 'ab\nx')).toBeNull();
    expect(typedBreakAt('abc', 'abc\nmore')).toBeNull();
  });
});

describe('enter', () => {
  it('splits at the caret and puts the caret at the start of the new line', () => {
    const { song: s, caret, key } = enter(song(), 'v', 'a', 6, counter());
    expect(texts(s)).toEqual(['hello ', 'world', 'second']);
    expect(chords(lines(s)[0]!)).toEqual(['G@0']);
    expect(chords(lines(s)[1]!)).toEqual(['D@0', 'Em@5']);
    expect(caret).toEqual({ lineId: 'n1', at: 0 });
    expect(key).toBeNull();
  });

  it('at the end keeps every chord on the line, the one after the last letter too', () => {
    const { song: s, caret } = enter(song(), 'v', 'a', 11, counter());
    expect(texts(s)).toEqual(['hello world', '', 'second']);
    expect(chords(lines(s)[0]!)).toEqual(['G@0', 'D@6', 'Em@11']);
    expect(lines(s)[1]!.chords).toEqual([]);
    expect(caret).toEqual({ lineId: 'n1', at: 0 });
  });

  it('at the start leaves an empty line above', () => {
    const { song: s } = enter(song(), 'v', 'a', 0, counter());
    expect(texts(s)).toEqual(['', 'hello world', 'second']);
    expect(lines(s)[0]!.id).toBe('a');
  });

  it('leaves the song alone for an unknown line', () => {
    const before = song();
    const { song: s, caret } = enter(before, 'v', 'zz', 1, counter());
    expect(s).toEqual(before);
    expect(caret).toBeNull();
  });
});

describe('backspace', () => {
  it('at the start of a line joins it onto the line before, caret at the join', () => {
    const edit = backspace(song(), 'v', 'b', { start: 0, end: 0 });
    expect(edit).not.toBeNull();
    expect(edit!.key).toBeNull();
    expect(texts(edit!.song)).toEqual(['hello worldsecond']);
    expect(chords(lines(edit!.song)[0]!)).toEqual(['G@0', 'D@6', 'Em@11', 'C@13']);
    expect(edit!.caret).toEqual({ lineId: 'a', at: 11 });
  });

  it('is not ours anywhere but the very start, or with a selection', () => {
    expect(backspace(song(), 'v', 'b', { start: 1, end: 1 })).toBeNull();
    expect(backspace(song(), 'v', 'b', { start: 0, end: 3 })).toBeNull();
  });

  it('does nothing on the first line of a section', () => {
    expect(backspace(song(), 'v', 'a', { start: 0, end: 0 })).toBeNull();
  });
});

describe('cutToLimit', () => {
  it('keeps a short text and cuts a long one by code points', () => {
    expect(cutToLimit('abc', 3)).toBe('abc');
    expect(cutToLimit('a\u{1F3B5}b\u{1F3B5}', 3)).toBe('a\u{1F3B5}b');
  });
});

describe('typeText', () => {
  it('cuts a paste over the limit instead of dropping it', () => {
    const { song: s } = typeText(song(), 'v', 'b', 'x'.repeat(100_050), counter());
    expect(texts(s)[1]).toHaveLength(100_000);
  });

  it('plain typing keeps the field caret and moves chords with their letters', () => {
    const { song: s, caret, key } = typeText(song(), 'v', 'a', 'oh hello world', counter());
    expect(key).toBe('type:a');
    expect(texts(s)).toEqual(['oh hello world', 'second']);
    expect(chords(lines(s)[0]!)).toEqual(['G@3', 'D@9', 'Em@14']);
    expect(caret).toBeNull();
  });

  it('a single typed break is Enter', () => {
    const { song: s, caret, key } = typeText(song(), 'v', 'a', 'hello world\n', counter());
    expect(key).toBeNull();
    expect(texts(s)).toEqual(['hello world', '', 'second']);
    expect(chords(lines(s)[0]!)).toEqual(['G@0', 'D@6', 'Em@11']);
    expect(caret).toEqual({ lineId: 'n1', at: 0 });
  });

  it('a paste of several lines splits them; the caret goes to the end of the last', () => {
    const { song: s, caret, key } = typeText(song(), 'v', 'b', 'one\ntwo\r\nthree', counter());
    expect(key).toBeNull();
    expect(texts(s)).toEqual(['hello world', 'one', 'two', 'three']);
    expect(lines(s)[1]!.id).toBe('b');
    expect(caret).toEqual({ lineId: 'n2', at: 5 });
  });

  it('a paste ending in a break leaves the caret on the empty last line', () => {
    const { song: s, caret } = typeText(song(), 'v', 'b', 'one\ntwo\n', counter());
    expect(texts(s)).toEqual(['hello world', 'one', 'two', '']);
    expect(caret).toEqual({ lineId: 'n2', at: 0 });
  });

  it('leaves the song alone for an unknown line', () => {
    const before = song();
    const edit = typeText(before, 'v', 'zz', 'x');
    expect(edit.song).toBe(before);
    expect(edit.key).toBeNull();
  });
});

describe('withEditableLines', () => {
  it('gives a played section with no lines one empty line', () => {
    const empty = { ...song(), sections: { v: { ...song().sections.v!, lines: [] } } };
    expect(lines(withEditableLines(empty, counter()))).toEqual([{ id: 'n1', text: '', chords: [] }]);
  });

  it('returns the same song when every section has a line', () => {
    const s = song();
    expect(withEditableLines(s, counter())).toBe(s);
  });
});
