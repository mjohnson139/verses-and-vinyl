import { chordSheet, layoutLine } from '../chordSheet';
import { paperPlanets, line } from './fixtures';

const chord = (symbol: string, offset: number) => ({ id: `c${offset}`, symbol, offset });
const withChords = (text: string, chords: [string, number][]) => ({ id: 'l', text, chords: chords.map(([s, o]) => chord(s, o)) });

describe('layoutLine', () => {
  it('puts chords over their letters', () => {
    expect(layoutLine(line('a', 'Streetlights hum like a radio song', [['G'], ['Em', 'radio']]))).toEqual([
      { chords: 'G                       Em', lyric: 'Streetlights hum like a radio song' },
    ]);
  });

  it('pushes an overlapping chord right, one space after the previous one', () => {
    expect(layoutLine(withChords('abcdef', [['Cmaj7', 0], ['G', 2]]))).toEqual([{ chords: 'Cmaj7 G', lyric: 'abcdef' }]);
  });

  it('puts a chord past the end after the end', () => {
    expect(layoutLine(withChords('la', [['G', 2]]))).toEqual([{ chords: '  G', lyric: 'la' }]);
  });

  it('wraps at a space and re-bases chords on the second row', () => {
    expect(layoutLine(withChords('one two three four', [['G', 0], ['D', 8]]), 10)).toEqual([
      { chords: 'G', lyric: 'one two' },
      { chords: 'D', lyric: 'three four' },
    ]);
  });

  it('sends a chord exactly at the break to the next row, and drops the leading space', () => {
    expect(layoutLine(withChords('one two three', [['A', 7]]), 8)).toEqual([
      { chords: '', lyric: 'one two' },
      { chords: 'A', lyric: 'three' },
    ]);
  });

  it('breaks inside a word that is longer than the columns', () => {
    expect(layoutLine(withChords('abcdefghij', [['C', 6]]), 4)).toEqual([
      { chords: '', lyric: 'abcd' },
      { chords: '  C', lyric: 'efgh' },
      { chords: '', lyric: 'ij' },
    ]);
  });

  it('gives one row for a line with no text but chords, and one empty row for a blank line', () => {
    expect(layoutLine(withChords('', [['Am', 0]]))).toEqual([{ chords: 'Am', lyric: '' }]);
    expect(layoutLine(line('b', ''))).toEqual([{ chords: '', lyric: '' }]);
  });
});

describe('chordSheet', () => {
  it('lists sections in play order with the chorus repeated', () => {
    const sheet = chordSheet(paperPlanets());
    expect(sheet.title).toBe('Paper Planets');
    expect(sheet.key).toBe('G major');
    expect(sheet.bpm).toBe(92);
    expect(sheet.sections.map((s) => s.name)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  });

  it('drops trailing blank lines, keeps inner ones, and leaves out empty sections', () => {
    const song = paperPlanets();
    song.sections.v1!.lines = [line('a', 'first'), line('b', ''), line('c', 'second'), line('d', '  ')];
    song.sections.ch!.lines = [line('e', '')];
    const sheet = chordSheet(song);
    expect(sheet.sections.map((s) => s.name)).toEqual(['Verse 1', 'Verse 2']);
    expect(sheet.sections[0]!.rows.map((r) => r.lyric)).toEqual(['first', '', 'second']);
  });

  it('wraps long lines at the given columns', () => {
    const rows = chordSheet(paperPlanets(), { columns: 20 }).sections[0]!.rows;
    expect(rows.every((r) => r.lyric.length <= 20)).toBe(true);
    expect(rows.length).toBeGreaterThan(2);
  });
});

describe('layoutLine with emoji', () => {
  it('never breaks inside an emoji when it breaks a long word', () => {
    const rows = layoutLine(withChords('🎵🎵🎵🎵🎵', []), 3);
    expect(rows.map((r) => r.lyric)).toEqual(['🎵', '🎵', '🎵', '🎵', '🎵']);
  });
});
