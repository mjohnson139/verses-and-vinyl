import {
  changeChordSymbol,
  charBoundaries,
  cleanSymbol,
  joinLines,
  nudgeChord,
  placeChord,
  removeChord,
  retargetChords,
  setLineText,
  splitLine,
  nudgeTarget,
  tapStops,
} from '../anchors';
import { at, counter, line } from './fixtures';

// "Streetlights hum like a radio song": G@0, Em@24 (on the r of "radio").
const demo = () => line('L', 'Streetlights hum like a radio song', [['G'], ['Em', 'radio']]);

describe('typing: retargetChords', () => {
  it('moves a chord with its letter when text is inserted before it', () => {
    const l = demo();
    const after = 'Streetlights hum like an old radio song';
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['G@0', `Em@${after.indexOf('radio')}`]);
  });

  it('keeps chords before the edit where they are', () => {
    const l = demo();
    expect(at(retargetChords(l.text, l.text + ' tonight', l.chords))).toEqual(['G@0', 'Em@24']);
  });

  it('pushes the chord along when typing exactly at its offset', () => {
    const l = demo();
    const after = 'Streetlights hum like a sweet radio song';
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['G@0', `Em@${after.indexOf('radio')}`]);
  });

  it('typing at the very start moves a chord on the first letter', () => {
    const l = demo();
    expect(at(retargetChords(l.text, 'Oh ' + l.text, l.chords))).toEqual(['G@3', 'Em@27']);
  });

  it('keeps the chord at the cut when the letter under it is deleted', () => {
    const l = demo();
    const after = 'Streetlights hum like a adio song';
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['G@0', 'Em@24']);
  });

  it('keeps the chord at the cut when a whole word with the chord is deleted', () => {
    const l = demo();
    const after = 'Streetlights hum like a song'; // "radio " removed
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['G@0', 'Em@24']);
  });

  it('collapses a chord inside a deleted range to the start of the range', () => {
    const l = line('L', 'one two six', [['C', 'two', 1]]); // on the w
    const after = 'one six'; // "two " removed
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['C@4']);
  });

  it('moves a chord after a deletion back by the deleted length', () => {
    const l = demo();
    const after = 'Streetlights like a radio song'; // "hum " removed
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['G@0', 'Em@20']);
  });

  it('handles replacing a selection that spans a chord', () => {
    const l = line('L', 'one two three', [['C', 'two'], ['G', 'three']]);
    const after = 'one 2 three';
    expect(at(retargetChords(l.text, after, l.chords))).toEqual(['C@4', 'G@6']);
  });

  it('clearing the line leaves one chord, the last one, at 0', () => {
    const l = demo();
    expect(at(retargetChords(l.text, '', l.chords))).toEqual(['Em@0']);
  });

  it('keeps one chord per letter: the chord whose letter survived wins over one collapsed onto it', () => {
    const l = line('L', 'abc', [['A', 'b'], ['B', 'c']]);
    expect(retargetChords('abc', 'ac', l.chords)).toEqual([{ id: 'Lc2', symbol: 'B', offset: 1 }]);
  });

  it('still decides by position when chords are stored out of order', () => {
    const l = line('L', 'abc', [['B', 'c'], ['A', 'b']]);
    expect(at(retargetChords('abc', 'ac', l.chords))).toEqual(['B@1']);
  });

  it('collapses several chords in one deleted range to one', () => {
    const l = line('L', 'one two six', [['C', 'two'], ['G', 'two', 2]]);
    expect(at(retargetChords(l.text, 'one six', l.chords))).toEqual(['G@4']);
  });

  it('returns the same array when nothing changed', () => {
    const l = demo();
    expect(retargetChords(l.text, l.text, l.chords)).toBe(l.chords);
  });

  it('never leaves a chord inside a surrogate pair', () => {
    // 😀 is U+1F600 (😀) and 😁 is U+1F601 (😁): they share a high surrogate.
    const before = 'a😀b';
    const chords = [{ id: 'c', symbol: 'G', offset: 3 }]; // on b
    const after = 'a😁b';
    expect(at(retargetChords(before, after, chords))).toEqual(['G@3']);
    const onEmoji = [{ id: 'c', symbol: 'G', offset: 1 }];
    expect(at(retargetChords(before, 'ab', onEmoji))).toEqual(['G@1']);
  });
});

describe('paste: setLineText', () => {
  it('keeps one line, with the same id, when there is no line break', () => {
    const l = demo();
    const [only, ...rest] = setLineText(l, l.text + '!', counter('n'));
    expect(rest).toHaveLength(0);
    expect(only?.id).toBe('L');
    expect(at(only!.chords)).toEqual(['G@0', 'Em@24']);
  });

  it('splits pasted lines into lyric lines, each keeping its chords', () => {
    const l = line('L', 'first', [['C'], ['G', 'st']]);
    const out = setLineText(l, 'fir\nst', counter('n'));
    expect(out.map((x) => x.text)).toEqual(['fir', 'st']);
    expect(out.map((x) => x.id)).toEqual(['L', 'n1']);
    expect(at(out[0]!.chords)).toEqual(['C@0']);
    expect(at(out[1]!.chords)).toEqual(['G@0']);
  });

  it('pastes several lines into an empty line', () => {
    const l = line('L', '');
    const out = setLineText(l, 'one\ntwo\nthree', counter('n'));
    expect(out.map((x) => x.text)).toEqual(['one', 'two', 'three']);
    expect(out.map((x) => x.id)).toEqual(['L', 'n1', 'n2']);
  });

  it('treats \\r\\n and \\r as line breaks too, and leaves no stray \\r', () => {
    const l = line('L', '');
    expect(setLineText(l, 'one\r\ntwo\rthree', counter('n')).map((x) => x.text)).toEqual(['one', 'two', 'three']);
  });

  it('keeps a pasted blank line as an empty lyric line', () => {
    const l = line('L', '');
    expect(setLineText(l, 'one\n\ntwo', counter('n')).map((x) => x.text)).toEqual(['one', '', 'two']);
  });

  it('keeps chords after a paste in the middle with the text after it', () => {
    // Paste "A\nB" between "x " and "y": chords on x and y.
    const l = line('L', 'x y', [['C'], ['G', 'y']]);
    const out = setLineText(l, 'x A\nBy', counter('n'));
    expect(out.map((x) => x.text)).toEqual(['x A', 'By']);
    expect(at(out[0]!.chords)).toEqual(['C@0']);
    expect(at(out[1]!.chords)).toEqual(['G@1']);
  });

  it('moves a chord with its letter onto the next line when a break is pasted before it', () => {
    const l = line('L', 'ab', [['C', 'b']]); // C@1
    expect(at(setLineText(l, 'a\nb', counter('n'))[1]!.chords)).toEqual(['C@0']);
  });

  it('leaves a chord on a line break at the end of the line before it', () => {
    const l = line('L', 'ab', [['C', 'b']]); // C@1, then "b" is replaced by a break
    const out = setLineText(l, 'a\n', counter('n'));
    expect(at(out[0]!.chords)).toEqual(['C@1']);
    expect(out[1]!.chords).toEqual([]);
  });

  it('pushes a chord after the last letter to the end of text pasted after it', () => {
    const l = line('L', 'ab', [['C']]);
    l.chords[0]!.offset = 2;
    const out = setLineText(l, 'ab cd\nef', counter('n'));
    expect(out[0]!.chords).toEqual([]);
    expect(at(out[1]!.chords)).toEqual(['C@2']);
  });
});

describe('Enter: splitLine', () => {
  it('moves the text and chords after the cursor to a new line', () => {
    const l = demo();
    const [a, b] = splitLine(l, 24, counter('n'));
    expect(a.text).toBe('Streetlights hum like a ');
    expect(b.text).toBe('radio song');
    expect(a.id).toBe('L');
    expect(b.id).toBe('n1');
    expect(at(a.chords)).toEqual(['G@0']);
    expect(at(b.chords)).toEqual(['Em@0']);
  });

  it('at the start, moves everything to the new line and leaves an empty one', () => {
    const [a, b] = splitLine(demo(), 0, counter('n'));
    expect(a.text).toBe('');
    expect(a.chords).toEqual([]);
    expect(at(b.chords)).toEqual(['G@0', 'Em@24']);
  });

  it('at the end, keeps every chord on the first line, including one after the last letter', () => {
    const l = line('L', 'la la', [['C'], ['G']]);
    l.chords[1]!.offset = 5;
    const [a, b] = splitLine(l, 5, counter('n'));
    expect(at(a.chords)).toEqual(['C@0', 'G@5']);
    expect(b).toEqual({ id: 'n1', text: '', chords: [] });
  });
});

describe('Backspace at the start: joinLines', () => {
  it('shifts the second line’s chords by the first line’s length and keeps the first id', () => {
    const a = line('A', 'Paper planets ', [['C'], ['G', 'planets']]);
    const b = line('B', 'on my ceiling', [['D', 'ceiling']]);
    const j = joinLines(a, b);
    expect(j.id).toBe('A');
    expect(j.text).toBe('Paper planets on my ceiling');
    expect(at(j.chords)).toEqual(['C@0', 'G@6', 'D@20']);
  });

  it('gives way to the second line’s first chord when the first line ends with one', () => {
    const a = { id: 'A', text: 'ab', chords: [{ id: 'x', symbol: 'A', offset: 2 }] };
    const b = { id: 'B', text: 'cd', chords: [{ id: 'y', symbol: 'B', offset: 0 }] };
    expect(joinLines(a, b).chords).toEqual([{ id: 'y', symbol: 'B', offset: 2 }]);
  });

  it('split then join gives back the original line', () => {
    const l = demo();
    const [a, b] = splitLine(l, 13, counter('n'));
    const j = joinLines(a, b);
    expect(j.text).toBe(l.text);
    expect(at(j.chords)).toEqual(at(l.chords));
  });
});

describe('placing and editing chords', () => {
  it('places a chord and keeps chords in offset order', () => {
    const { line: l, chordId } = placeChord(demo(), 13, 'C', counter('n'));
    expect(chordId).toBe('n1');
    expect(at(l.chords)).toEqual(['G@0', 'C@13', 'Em@24']);
    expect(l.chords.map((c) => c.symbol)).toEqual(['G', 'C', 'Em']);
  });

  it('replaces a chord already on that letter: one chord per letter', () => {
    const { line: l } = placeChord(demo(), 0, 'Am', counter('n'));
    expect(at(l.chords)).toEqual(['Am@0', 'Em@24']);
  });

  it('can place a chord after the last letter', () => {
    const l = demo();
    expect(at(placeChord(l, l.text.length, 'D', counter('n')).line.chords)).toContain(`D@${l.text.length}`);
  });

  it('ignores an empty symbol and cleans brackets and length', () => {
    const l = demo();
    expect(placeChord(l, 3, '  ', counter('n'))).toEqual({ line: l, chordId: null });
    expect(cleanSymbol(' [G/B] ')).toBe('G/B');
    expect(cleanSymbol('Cmaj7add9sus4add11')).toHaveLength(12);
  });

  it('swaps a chord’s symbol and keeps its place and id', () => {
    const l = changeChordSymbol(demo(), 'Lc2', 'Em7');
    expect(l.chords[1]).toEqual({ id: 'Lc2', symbol: 'Em7', offset: 24 });
  });

  it('removes a chord', () => {
    expect(at(removeChord(demo(), 'Lc1').chords)).toEqual(['Em@24']);
  });
});

describe('nudge', () => {
  it('moves a chord one letter right or left', () => {
    const r = nudgeChord(demo(), 'Lc2', 1);
    expect(r.ok && at(r.line.chords)).toEqual(['G@0', 'Em@25']);
    const l = nudgeChord(demo(), 'Lc2', -1);
    expect(l.ok && at(l.line.chords)).toEqual(['G@0', 'Em@23']);
  });

  it('refuses at the start and end of the line', () => {
    expect(nudgeChord(demo(), 'Lc1', -1)).toEqual({ ok: false, reason: 'edge' });
    const l = line('L', 'ab', [['C']]);
    l.chords[0]!.offset = 2;
    expect(nudgeChord(l, 'Lc1', 1)).toEqual({ ok: false, reason: 'edge' });
  });

  it('refuses when another chord is already there', () => {
    const l = line('L', 'ab', [['C'], ['G', 'b']]);
    expect(nudgeChord(l, 'Lc1', 1)).toEqual({ ok: false, reason: 'occupied' });
  });

  it('steps over a whole emoji, never into the middle of it', () => {
    const l = { id: 'L', text: 'a😀b', chords: [{ id: 'c', symbol: 'G', offset: 1 }] };
    const r = nudgeChord(l, 'c', 1);
    expect(r.ok && at(r.line.chords)).toEqual(['G@3']);
    expect(charBoundaries('a😀b')).toEqual([0, 1, 3, 4]);
  });

  it('treats a chord stored inside an emoji as being on the emoji', () => {
    const l = { id: 'L', text: '😀b', chords: [{ id: 'c', symbol: 'G', offset: 1 }] };
    const r = nudgeChord(l, 'c', 1);
    expect(r.ok && at(r.line.chords)).toEqual(['G@2']);
  });

  it('reports a missing chord', () => {
    expect(nudgeChord(demo(), 'nope', 1)).toEqual({ ok: false, reason: 'missing' });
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

describe('nudgeTarget', () => {
  it('steps over the parts of a character and stops at the ends', () => {
    expect(nudgeTarget('a❤️b', 1, 1)).toBe(3);
    expect(nudgeTarget('a❤️b', 3, -1)).toBe(1);
    expect(nudgeTarget('ab', 0, -1)).toBeUndefined();
    expect(nudgeTarget('ab', 2, 1)).toBeUndefined();
  });
});
