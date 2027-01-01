import { array, assert, constantFrom, integer, option, property, record } from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  barBeats, barsToGrid, barsToText, cleanBars, cleanMeter, cleanShape, cleanSongChart, formatTime, isChordName, parseBarRow, parseBars, parseTime,
  setSectionChart, setSongInfo, setStartTime, soundingKey,
} from '../chart';
import { makeUnique } from '../arrange';
import { applyChanges, buildReview } from '../review';
import { isBlankSong } from '../song';
import { soundBrief, soundPrompt } from '../sound';
import { parseStoredSong } from '../stored';
import { sameContent, snapshotOf } from '../versions';
import type { BarRow, Song } from '../types';
import { counter, paperPlanets } from './fixtures';

const ROWS: BarRow[] = [{ bars: [[{ symbol: 'Em7' }], [{ symbol: 'Em7', beats: 2 }, { symbol: 'D/F#', beats: 2 }]], repeat: 2 }, { bars: [[{ symbol: 'Cadd9' }]] }];

const chartSong = (): Song => {
  let s = setSongInfo(paperPlanets(), { capo: 3, meter: '4/4', writer: 'Matt Johnson', copyright: '2027 Matt Johnson', playNote: 'Start slow' });
  s = setSectionChart(s, 'ch', { bars: ROWS, playNote: 'Keep the pulse' });
  s = setStartTime(setStartTime(s, 'o2', 63), 'o4', 140.5);
  return { ...s, shapes: { Cadd9: [null, 3, 2, 0, 3, 3] } };
};

describe('chord names', () => {
  it.each(['G', 'Am', 'Em7', 'Cadd9', 'D/F#', 'F#m7b5', 'Bbmaj7', 'E7sus4', 'C#dim', 'Gaug', 'G+', 'Asus2', 'C6/9', 'B♭', 'N.C.', 'E7#9', 'Dm(maj7)', 'G5', 'Bo7', 'Am7/G'])('reads %s', (c) => {
    expect(isChordName(c)).toBe(true);
  });
  it.each(['Bridge', 'Chorus', 'Break', 'End', 'Drop', 'Coda', 'Fade', 'Add', 'Bass', 'Big', 'Go', 'Dad', 'Guitar', 'Instrumental', 'Be', 'H', '', 'Am I', 'Early'])('does not read "%s"', (c) => {
    expect(isChordName(c)).toBe(false);
  });
});

describe('bar maps', () => {
  it('reads and writes split beats and repeats', () => {
    const text = '| Em7 | Em7(2) D/F#(2) | x2\n| Cadd9 |';
    expect(parseBars(text)).toEqual({ ok: true, rows: ROWS });
    expect(barsToText(ROWS)).toBe(text);
    expect(barsToGrid(ROWS, 4)).toEqual(['|: Em7 . . . | Em7 . D/F# . :|', '| Cadd9 . . . |']);
  });
  it('takes rows typed without bar lines at the ends, and names the line that is wrong', () => {
    expect(parseBars('G | C(2) D(2)')).toEqual({ ok: true, rows: [{ bars: [[{ symbol: 'G' }], [{ symbol: 'C', beats: 2 }, { symbol: 'D', beats: 2 }]] }] });
    expect(parseBars('| G | C |\nhello there')).toEqual({ ok: false, bad: 'hello there' });
    expect(parseBars('  \n')).toEqual({ ok: true, rows: [] });
  });
  it('reads grid lines: dots, %, margins and repeats', () => {
    expect(parseBarRow('| G . . . | % | C . D . |')).toEqual({ bars: [[{ symbol: 'G' }], [{ symbol: 'G' }], [{ symbol: 'C', beats: 2 }, { symbol: 'D', beats: 2 }]] });
    expect(parseBarRow('A |: G | C :| x3')).toEqual({ bars: [[{ symbol: 'G' }], [{ symbol: 'C' }]], repeat: 3 });
    expect(parseBarRow('| Cadd9 | Cadd9(2) D(2) |  x2*')?.repeat).toBe(2);
    expect(parseBarRow('| just words |')).toBeNull();
  });
  it('shares the beats that are left', () => {
    expect(barBeats([{ symbol: 'G' }, { symbol: 'D' }], 4)).toEqual([2, 2]);
    expect(barBeats([{ symbol: 'G', beats: 3 }, { symbol: 'D' }], 4)).toEqual([3, 1]);
    expect(barBeats([{ symbol: 'G' }, { symbol: 'D' }], 3)).toEqual([2, 1]);
  });
  it('the text form reads back as the same bars', () => {
    const chord = record({ symbol: constantFrom('G', 'D/F#', 'Cadd9', 'Em7'), beats: option(integer({ min: 1, max: 3 }), { nil: undefined }) });
    const row = record({ bars: array(array(chord, { minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 5 }), repeat: option(integer({ min: 2, max: 16 }), { nil: undefined }) });
    assert(
      property(array(row, { minLength: 1, maxLength: 4 }), (raw) => {
        const rows = cleanBars(raw)!;
        expect(parseBars(barsToText(rows))).toEqual({ ok: true, rows });
      }),
    );
  });
});

describe('cleaning', () => {
  it('drops bad values and keeps the song', () => {
    expect(cleanSongChart({ capo: 40, meter: 'fast', writer: 7, copyright: '  ', shapes: { G: [1, 2] } })).toEqual({});
    expect(cleanMeter(' 6 / 8 ')).toBe('6/8');
    expect(cleanMeter('4/3')).toBeUndefined();
    expect(cleanShape([null, 3, 2, 0, 3, 3])).toEqual([null, 3, 2, 0, 3, 3]);
    expect(cleanShape([null, 3, 2, 0, 3, 99])).toBeUndefined();
    expect(cleanBars([{ bars: [[{ symbol: 'G', beats: 1.5 }, { symbol: '' }], []] }, { bars: [] }, 3])).toEqual([{ bars: [[{ symbol: 'G' }]] }]);
    expect(cleanBars('x')).toBeUndefined();
  });
  it('times read and write', () => {
    expect(parseTime('1:03.5')).toBe(63.5);
    expect(parseTime('83')).toBe(83);
    expect(parseTime('1:75')).toBeNull();
    expect([formatTime(63), formatTime(0.7), formatTime(140.5), formatTime(59.96)]).toEqual(['1:03', '0:00.7', '2:20.5', '1:00']);
  });
  it('a stored song keeps every field, and an old song gets none', () => {
    const s = chartSong();
    expect(parseStoredSong(JSON.stringify(s))).toEqual({ ok: true, value: s, repaired: false });
    const old = parseStoredSong(JSON.stringify(paperPlanets()));
    expect(old).toMatchObject({ ok: true, repaired: false });
    expect(old.ok && Object.keys(old.value).some((k) => ['capo', 'meter', 'shapes', 'writer'].includes(k))).toBe(false);
  });
});

describe('edits', () => {
  it('give the same object when nothing changes', () => {
    const s = chartSong();
    expect(setSongInfo(s, { capo: 3 })).toBe(s);
    expect(setSectionChart(s, 'ch', { bars: ROWS })).toBe(s);
    expect(setSectionChart(s, 'nope', { bars: null })).toBe(s);
    expect(setStartTime(s, 'o2', 63)).toBe(s);
  });
  it('clear with null', () => {
    const s = setStartTime(setSectionChart(setSongInfo(chartSong(), { capo: null }), 'ch', { bars: null }), 'o2', null);
    expect('capo' in s || 'bars' in s.sections.ch! || 'startsAt' in s.arrangement[1]!).toBe(false);
    expect(s.sections.ch!.playNote).toBe('Keep the pulse');
  });
  it('Make Unique copies the bar map and keeps the start time', () => {
    const r = makeUnique(chartSong(), 'o4', counter())!;
    expect(r.song.sections[r.sectionId]).toMatchObject({ bars: ROWS, playNote: 'Keep the pulse' });
    expect(r.song.arrangement[3]!.startsAt).toBe(140.5);
  });
  it('a song with only a bar map is not blank', () => {
    const s: Song = { ...paperPlanets(), title: '', sound: '', sections: { a: { id: 'a', kind: 'custom', name: 'Break', lines: [], bars: ROWS } }, arrangement: [{ id: 'o', sectionId: 'a' }] };
    expect(isBlankSong(s)).toBe(false);
  });
});

describe('versions', () => {
  it('see a change in each new field, and restore it', () => {
    const now = chartSong();
    const before = paperPlanets();
    expect(sameContent(snapshotOf(now), snapshotOf(before))).toBe(false);
    for (const edit of [setSongInfo(now, { capo: 2 }), setSectionChart(now, 'ch', { bars: null }), setStartTime(now, 'o2', 1), { ...now, shapes: {} }]) expect(sameContent(snapshotOf(now), snapshotOf(edit))).toBe(false);
    const review = buildReview(before, snapshotOf(now));
    expect(review.changes.map((c) => (c.type === 'meta' ? c.field : c.type))).toEqual(['capo', 'meter', 'writer', 'copyright', 'playNote', 'shapes', 'startTimes', 'chart']);
    const restored = applyChanges(before, review);
    expect(restored).toMatchObject({ capo: 3, meter: '4/4', writer: 'Matt Johnson' });
    expect(restored.sections.ch).toMatchObject({ bars: ROWS, playNote: 'Keep the pulse' });
    expect(applyChanges(before, review, () => false)).toEqual(before);
    const back = applyChanges(now, buildReview(now, snapshotOf(before)));
    expect('capo' in back || 'bars' in back.sections.ch!).toBe(false);
  });
  it('a section that only the version has comes back with its bar map', () => {
    const now = { ...paperPlanets(), sections: { v1: paperPlanets().sections.v1! }, arrangement: [{ id: 'o1', sectionId: 'v1' }] };
    expect(applyChanges(now, buildReview(now, snapshotOf(chartSong()))).sections.ch?.bars).toEqual(ROWS);
  });
});

describe('the capo and the key', () => {
  it('the sounding key goes up by the capo, and music prompts use it', () => {
    expect(soundingKey({ key: 'G major', capo: 3 })).toBe('Bb major');
    expect(soundingKey({ key: 'E minor', capo: 3 })).toBe('G minor');
    expect(soundingKey({ key: 'G major' })).toBe('G major');
    expect(soundingKey({ key: '', capo: 3 })).toBe('');
    expect(soundPrompt(chartSong())).toContain('key of Bb major');
    expect(soundBrief(chartSong())).toContain('(shapes, capo 3)');
  });
});

it('a typed row with a mistake at the end is refused, not cut', () => {
  for (const t of ['| G | C | Dmj', '| G | H', '| G | C(2) D(2', '| G | C | and so on']) expect(parseBars(t)).toMatchObject({ ok: false, bad: t });
  for (const t of ['| G | C', '| G | C | x2', '| G | C | 2x', '| G | C | (x2)', '| G | C | x2*', '|: G | C :| x3', '| G | (let ring)']) expect(parseBars(t).ok, t).toBe(true);
});
