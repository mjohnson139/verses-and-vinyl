import { createSong } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { runSongAction } from '../../store/actions';
import { shouldCheckpoint } from '../historySheet';
import { barsProblem, barsText, chartAt, chartLine, onlyBars, showsChart, startFromText } from '../sectionChart';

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

  it('shows in Chords mode, and in Lyrics mode only for a part with no words', () => {
    const song = blank();
    const occ = song.arrangement[0]!;
    expect(showsChart(song.sections[occ.sectionId]!, undefined, true)).toBe(false);
    const withBars = act(song, 'setBars', { sectionId: occ.sectionId, bars: '| G | C |', playNote: 'Soft' });
    const section = withBars.sections[occ.sectionId]!;
    expect(barsText(section)).toContain('G');
    expect(chartLine(section, 63)).toBe('1:03 · Soft');
    expect(showsChart(section, undefined, false)).toBe(true);
    const sung = { ...section, lines: [{ id: 'l', text: 'words', chords: [] }] };
    expect([onlyBars(section), onlyBars(sung), onlyBars(song.sections[occ.sectionId]!)]).toEqual([true, false, false]);
    expect([showsChart(sung, undefined, true), showsChart(sung, undefined, false)]).toEqual([true, false]);
    expect(shouldCheckpoint({ ...withBars, title: '' })).toBe(true);
  });

  it('finds nothing for a part that is gone', () => {
    expect(chartAt(blank(), 'gone')).toBeNull();
    expect(chartAt(blank(), null)).toBeNull();
  });
});
