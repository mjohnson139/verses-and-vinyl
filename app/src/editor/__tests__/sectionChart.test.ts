import { createSong } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { runSongAction } from '../../store/actions';
import { shouldCheckpoint } from '../historySheet';
import { barsProblem, barsText, chartAt, noteToShow, onlyBars, showsBarChords, startFromText } from '../sectionChart';

let n = 0;
const act = (song: Song, name: string, input: object): Song => runSongAction(song, name, input);
const blank = () => createSong(0, () => `i${++n}`);

describe('the bar map of a section (#264)', () => {
  it('names the line that is not a row of chords, and says nothing for a good or empty map', () => {
    expect(barsProblem('| G | C(2) D(2) |')).toBe('');
    expect(barsProblem('')).toBe('');
    expect(barsProblem('| G |\nhello there')).toContain('hello there');
  });

  it('reads a start time, an empty box, and a bad time', () => {
    expect([startFromText('1:03'), startFromText(' '), startFromText('soon')]).toEqual([63, null, undefined]);
  });

  it('shows the chords of the bars only when no line has chords, and the note with them or in Chords mode', () => {
    const song = blank();
    const { sectionId } = song.arrangement[0]!;
    expect(showsBarChords(song.sections[sectionId]!)).toBe(false);
    const withBars = act(song, 'setBars', { sectionId, bars: '| G | C |', playNote: 'Soft' });
    const section = withBars.sections[sectionId]!;
    expect(barsText(section)).toContain('G');
    const words = { ...section, lines: [{ id: 'l', text: 'words', chords: [] }] };
    const sung = { ...section, lines: [{ id: 'l', text: 'words', chords: [{ id: 'c', offset: 0, symbol: 'G' }] }] };
    expect([section, words, sung].map(showsBarChords)).toEqual([true, true, false]);
    expect([section, words, sung].map(onlyBars)).toEqual([true, false, false]);
    expect([noteToShow(section, false), noteToShow(sung, false), noteToShow(sung, true)]).toEqual(['Soft', '', 'Soft']);
    expect(shouldCheckpoint({ ...withBars, title: '' })).toBe(true);
  });

  it('finds nothing for a part that is gone', () => {
    expect(chartAt(blank(), 'gone')).toBeNull();
    expect(chartAt(blank(), null)).toBeNull();
  });
});
