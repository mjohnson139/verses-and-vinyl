import type { LyricLine, Song } from '@verses-and-vinyl/domain';
import {
  canNudge,
  findSelected,
  letterContext,
  nudgeSelected,
  pickerChordsLabel,
  placeFromPicker,
  removeSelected,
  restoreChord,
  scrollForTap,
  tapLetter,
  undoRemoval,
  usedChords,
} from '../chordMode';

const counter = () => {
  let n = 0;
  return () => `new${++n}`;
};

const lineOf = (id: string, text: string, chords: [string, string, number][] = []): LyricLine => ({
  id,
  text,
  chords: chords.map(([cid, symbol, offset]) => ({ id: cid, symbol, offset })),
});

function songOf(lines: LyricLine[], key?: string): Song {
  return {
    id: 's',
    title: '',
    sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines } },
    arrangement: [{ id: 'o1', sectionId: 'v' }],
    key,
    updatedAt: 0,
    schemaVersion: 1,
  };
}

const ref = { sectionId: 'v', lineId: 'l1' };
const chordsOf = (song: Song, lineId = 'l1') => song.sections.v!.lines.find((l) => l.id === lineId)!.chords;

describe('tapLetter', () => {
  const song = songOf([lineOf('l1', 'hello world', [['c1', 'G', 6]])]);
  it('opens the picker on a letter with no chord', () => {
    expect(tapLetter(song, ref, 2)).toEqual({ picker: { ...ref, offset: 2 } });
  });
  it('selects the chord on a letter that has one', () => {
    expect(tapLetter(song, ref, 6)).toEqual({ selected: { ...ref, chordId: 'c1' } });
  });
});

describe('placeFromPicker', () => {
  const song = songOf([lineOf('l1', 'hello world', [['c1', 'G', 6]])]);
  it('places a new chord', () => {
    const r = placeFromPicker(song, { ...ref, offset: 2 }, 'Am', counter())!;
    expect(r.chordId).toBe('new1');
    expect(chordsOf(r.song)).toEqual([
      { id: 'new1', symbol: 'Am', offset: 2 },
      { id: 'c1', symbol: 'G', offset: 6 },
    ]);
  });
  it('replaces the chord already on the letter (one per letter)', () => {
    const r = placeFromPicker(song, { ...ref, offset: 6 }, 'D', counter())!;
    expect(chordsOf(r.song)).toEqual([{ id: 'new1', symbol: 'D', offset: 6 }]);
  });
  it('swap keeps the id and the offset', () => {
    const r = placeFromPicker(song, { ...ref, offset: 6, replace: 'c1' }, 'Em', counter())!;
    expect(r.chordId).toBe('c1');
    expect(chordsOf(r.song)).toEqual([{ id: 'c1', symbol: 'Em', offset: 6 }]);
  });
  it('is null for an empty or blank symbol, a line that is gone, or a swap of a chord that is gone', () => {
    expect(placeFromPicker(song, { ...ref, offset: 2 }, '')).toBeNull();
    expect(placeFromPicker(song, { ...ref, offset: 2 }, '  [] ')).toBeNull();
    expect(placeFromPicker(song, { sectionId: 'v', lineId: 'nope', offset: 2 }, 'C')).toBeNull();
    expect(placeFromPicker(song, { ...ref, offset: 6, replace: 'zz' }, 'C')).toBeNull();
  });
  it('cleans the symbol', () => {
    const r = placeFromPicker(song, { ...ref, offset: 2 }, ' [Cmaj7] ', counter())!;
    expect(chordsOf(r.song)[0]!.symbol).toBe('Cmaj7');
  });
  it('does not change the song it was given', () => {
    placeFromPicker(song, { ...ref, offset: 2 }, 'Am', counter());
    expect(chordsOf(song)).toHaveLength(1);
  });
});

describe('nudge', () => {
  const song = songOf([lineOf('l1', 'abcd', [['c1', 'G', 1], ['c2', 'D', 2], ['c3', 'A', 4]])]);
  const sel = (chordId: string) => ({ ...ref, chordId });
  it('moves a chord one letter', () => {
    const r = nudgeSelected(song, sel('c1'), -1) as { song: Song };
    expect(chordsOf(r.song).find((c) => c.id === 'c1')!.offset).toBe(0);
  });
  it('is null at the edge and for a chord that is gone', () => {
    expect(nudgeSelected(song, sel('c3'), 1)).toBeNull();
    expect(nudgeSelected(song, sel('zz'), 1)).toBeNull();
  });
  it('says so when the next letter has a chord', () => {
    expect(nudgeSelected(song, sel('c1'), 1)).toEqual({ message: 'Another chord is already there' });
  });
  it('canNudge is false at each end and on an empty line', () => {
    const line = song.sections.v!.lines[0]!;
    expect(canNudge({ ...line, chords: [{ id: 'a', symbol: 'C', offset: 0 }] }, { id: 'a', symbol: 'C', offset: 0 })).toEqual({ left: false, right: true });
    expect(canNudge(line, line.chords[2]!)).toEqual({ left: true, right: false });
    expect(canNudge(line, line.chords[0]!)).toEqual({ left: true, right: true });
    const empty = lineOf('e', '', [['x', 'C', 0]]);
    expect(canNudge(empty, empty.chords[0]!)).toEqual({ left: false, right: false });
  });
  it('steps over a whole emoji or accented letter, as a tap would', () => {
    // "a❤️b": the heart is U+2764 + U+FE0F (offsets 1-3); "e\u0301" is e + a combining accent.
    for (const text of ['a\u2764\uFE0Fb', 'ae\u0301b', 'a\u{1F468}\u200D\u{1F469}\u200D\u{1F467}b']) {
      const s2 = songOf([lineOf('l1', text, [['c1', 'G', 1]])]);
      const right = nudgeSelected(s2, { ...ref, chordId: 'c1' }, 1) as { song: Song };
      expect(chordsOf(right.song)[0]!.offset).toBe(text.length - 1);
      const back = nudgeSelected(right.song, { ...ref, chordId: 'c1' }, -1) as { song: Song };
      expect(chordsOf(back.song)[0]!.offset).toBe(1);
    }
  });
  it('moves a chord stuck inside an emoji out to the next stop either way', () => {
    const s2 = songOf([lineOf('l1', 'a\u2764\uFE0Fb', [['c1', 'G', 2]])]);
    expect(chordsOf((nudgeSelected(s2, { ...ref, chordId: 'c1' }, -1) as { song: Song }).song)[0]!.offset).toBe(1);
    expect(chordsOf((nudgeSelected(s2, { ...ref, chordId: 'c1' }, 1) as { song: Song }).song)[0]!.offset).toBe(3);
  });
});

describe('remove and restore', () => {
  const song = songOf([lineOf('l1', 'hello world', [['c1', 'G', 0], ['c2', 'D', 6]])]);
  const sel = { ...ref, chordId: 'c1' };
  it('findSelected is null when the chord is gone', () => {
    expect(findSelected(song, sel)?.chord.symbol).toBe('G');
    expect(findSelected(song, { ...sel, chordId: 'zz' })).toBeNull();
  });
  it('puts the chord back on its letter (as a new chord: a placeChord action)', () => {
    const r = removeSelected(song, sel)!;
    expect(chordsOf(r.song)).toHaveLength(1);
    const back = restoreChord(r.song, r.removed, counter());
    expect(back.sections.v!.lines[0]!.chords.map((c) => [c.id, c.symbol, c.offset])).toEqual([['new1', 'G', 0], ['c2', 'D', 6]]);
  });
  it('brings back a legacy long or bracketed symbol, cleaned', () => {
    const r = removeSelected(song, sel)!;
    const long = restoreChord(r.song, { ...r.removed, chord: { id: 'c1', symbol: 'Gmaj7add9sus4b5', offset: 0 } }, counter());
    expect(long.sections.v!.lines[0]!.chords.find((c) => c.offset === 0)!.symbol).toBe('Gmaj7add9sus');
    const bracketed = restoreChord(r.song, { ...r.removed, chord: { id: 'c1', symbol: '[Am]', offset: 0 } }, counter());
    expect(bracketed.sections.v!.lines[0]!.chords.find((c) => c.offset === 0)!.symbol).toBe('Am');
  });
  it('returns the same song when the line is gone or the letter is taken', () => {
    const r = removeSelected(song, sel)!;
    const gone = songOf([]);
    expect(restoreChord(gone, r.removed)).toBe(gone);
    const taken = placeFromPicker(r.song, { ...ref, offset: 0 }, 'C', counter())!.song;
    expect(restoreChord(taken, r.removed)).toBe(taken);
  });
  it('returns the same song when the offset is past the text', () => {
    const r = removeSelected(song, sel)!;
    const shorter = songOf([lineOf('l1', 'hi')]);
    expect(restoreChord(shorter, { ...r.removed, chord: { id: 'c1', symbol: 'G', offset: 6 } })).toBe(shorter);
  });
});

describe('undoRemoval', () => {
  const song = songOf([lineOf('l1', 'hello world', [['c1', 'G', 0]])]);
  const removed = removeSelected(song, { ...ref, chordId: 'c1' })!;
  it('puts the chord back', () => {
    const back = (undoRemoval(removed.song, removed.removed) as { song: Song }).song;
    expect(back.sections.v!.lines[0]!.chords.map((c) => [c.symbol, c.offset])).toEqual([['G', 0]]);
  });
  it('says so when another chord took the letter', () => {
    const taken = placeFromPicker(removed.song, { ...ref, offset: 0 }, 'C', counter())!.song;
    expect(undoRemoval(taken, removed.removed)).toEqual({ message: 'Another chord is already there' });
  });
  it('is null when the line is gone', () => {
    expect(undoRemoval(songOf([]), removed.removed)).toBeNull();
  });
});

describe('scrollForTap', () => {
  it('brings the tapped letter up to just under the top of the song', () => {
    expect(scrollForTap(100, 700, 200)).toBe(540);
  });
  it('never scrolls above the top', () => {
    expect(scrollForTap(0, 230, 200)).toBe(0);
  });
});

describe('usedChords', () => {
  it('follows play order, each line left to right, once each, across a linked repeat', () => {
    const song: Song = {
      id: 's',
      title: '',
      sections: {
        v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [lineOf('a', 'one two', [['1', 'D', 4], ['2', 'G', 0]])] },
        c: { id: 'c', kind: 'chorus', name: 'Chorus', lines: [lineOf('b', 'la la', [['3', 'Em', 0], ['4', 'D', 3]])] },
      },
      arrangement: [
        { id: 'o1', sectionId: 'v' },
        { id: 'o2', sectionId: 'c' },
        { id: 'o3', sectionId: 'c' },
      ],
      updatedAt: 0,
      schemaVersion: 1,
    };
    expect(usedChords(song)).toEqual(['G', 'D', 'Em']);
  });
});

describe('letterContext', () => {
  it('is the end past the last letter', () => {
    expect(letterContext('hello', 5)).toEqual({ isEnd: true });
  });
  it('gives the word around a letter', () => {
    expect(letterContext('hello world', 2)).toEqual({ isEnd: false, before: 'he', ch: 'l', after: 'lo' });
  });
  it('shows a space as a symbol', () => {
    expect(letterContext('hello world', 5)).toEqual({ isEnd: false, before: 'hello', ch: '␣', after: '' });
  });
  it('handles an accented letter and an emoji as one letter', () => {
    expect(letterContext('Café au', 3)).toEqual({ isEnd: false, before: 'Caf', ch: 'é', after: '' });
    expect(letterContext('I 🎸 you', 2)).toEqual({ isEnd: false, before: '', ch: '🎸', after: '' });
  });
});

describe('pickerChordsLabel', () => {
  it('names the key, or says common chords', () => {
    expect(pickerChordsLabel('G major')).toBe('Key of G major');
    expect(pickerChordsLabel('')).toBe('Common chords');
    expect(pickerChordsLabel(undefined)).toBe('Common chords');
  });
});
