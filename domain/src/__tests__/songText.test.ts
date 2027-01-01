import { array, assert, boolean, constantFrom, integer, option, property, record } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { setSectionChart, setSongInfo, setStartTime } from '../chart';
import { sunoLyrics, toChordPro, toLyrics } from '../export';
import { readInlineChords, readKey, readSongText } from '../songText';
import { sunoShareText, sunoStyle, sunoText } from '../sound';
import { barBeats } from '../chart';
import { isBlankLine } from '../anchors';
import { displayTitle } from '../song';
import type { Bar, Song } from '../types';
import { songArb } from './arbitraries';
import { at, counter, paperPlanets } from './fixtures';
import { COMMENT_CHART } from './commentChart';

const read = (text: string, more: { title?: string; sound?: string } = {}) => readSongText({ text, ...more }, 5, counter());
const parts = (s: Song) => s.arrangement.map((o) => s.sections[o.sectionId]!.name);
const words = (s: Song) => s.arrangement.map((o) => s.sections[o.sectionId]!.lines.map((l) => l.text));

/** What a listener or a player gets from a song, with no ids: what a round trip must keep. */
function heard(s: Song) {
  const perBar = Number((s.meter ?? '4/4').split('/')[0]);
  return {
    title: displayTitle(s), key: s.key ?? '', bpm: s.bpm ?? null, sound: (s.sound ?? '').trim(), instrumental: !!s.instrumental, players: s.players ?? [],
    capo: s.capo, meter: s.meter, writer: s.writer, copyright: s.copyright, playNote: s.playNote, shapes: s.shapes,
    parts: s.arrangement.flatMap((o) => {
      const sec = s.sections[o.sectionId]!;
      const lines = sec.lines.slice();
      while (lines.length && isBlankLine(lines.at(-1)!)) lines.pop();
      if (!lines.length && !sec.bars && !sec.playNote && o.startsAt === undefined) return [];
      return [{
        kind: sec.kind, name: sec.name, startsAt: o.startsAt, note: sec.playNote,
        // Spaces at the end of a line are not words.
        lines: lines.map((l) => [l.text.trimEnd(), at(l.chords)]),
        bars: sec.bars?.map((r) => ({ repeat: r.repeat, bars: r.bars.map((b) => b.map((c, i) => [c.symbol, barBeats(b, perBar)[i]])) })),
      }];
    }),
  };
}

const SUNO = `[Intro]
Kettle's got a tune to hum

[Verse 1]
Seven umbrellas by the door
Puddles mapping out the floor

[Chorus]
I keep my thunderstorms in a drawer
Folded

[Instrumental Break]

[Bridge]
Who let the hail out?

[Chorus]
I keep my thunderstorms in a drawer
Folded

[Outro]`;
const STYLE = 'Cosy kitchen folk, 104 BPM, teaspoon percussion and upright bass. Close, dry vocal. Small room, no reverb.';

describe('a song from Suno', () => {
  it('comes in with its parts, its style and its tempo', () => {
    const { song, format, skipped } = read(SUNO, { title: 'Thunderstorms in a Drawer', sound: STYLE });
    expect(format).toBe('tags');
    expect(skipped).toEqual([]);
    expect(song).toMatchObject({ title: 'Thunderstorms in a Drawer', sound: STYLE, bpm: 104 });
    expect(parts(song)).toEqual(['Intro', 'Verse 1', 'Chorus', 'Instrumental Break', 'Bridge', 'Chorus', 'Outro']);
    expect(song.arrangement[2]!.sectionId).toBe(song.arrangement[5]!.sectionId); // the repeat is linked
    expect(Object.values(song.sections).map((s) => s.kind)).toEqual(['intro', 'verse', 'chorus', 'custom', 'bridge', 'outro']);
  });
  it('goes back to Suno the same', () => {
    const { song } = read(SUNO, { title: 'Thunderstorms in a Drawer', sound: STYLE });
    expect(sunoText(song)).toEqual({ title: 'Thunderstorms in a Drawer', style: STYLE, lyrics: SUNO });
    const again = read(sunoShareText(song)).song;
    expect(heard(again)).toEqual(heard(song));
  });
  it('a label alone plays the part from before; a cue stays with its part', () => {
    const { song } = read('[Chorus]\nLa la\n\n[Verse 1: soft, close]\nHey\n\n[Chorus]\n\n[Bridge: full band drops out and only the piano plays on]\nOoh [whispered] yes');
    expect(song.arrangement[2]!.sectionId).toBe(song.arrangement[0]!.sectionId);
    expect(parts(song)).toEqual(['Chorus', 'Verse 1: soft, close', 'Chorus', 'Bridge']);
    expect(Object.values(song.sections)[2]).toMatchObject({ playNote: 'full band drops out and only the piano plays on', lines: [{ text: 'Ooh [whispered] yes', chords: [] }] });
  });
  it('adds players, key and tempo to the style only when the style does not say them', () => {
    const song = { ...paperPlanets(), capo: 3, sound: 'warm folk', players: [{ instrument: 'nylon guitar', qualities: 'soft', name: 'Nava' }] };
    expect(sunoStyle(song)).toBe('warm folk, nylon guitar (soft), Bb major, 92 BPM');
    expect(sunoStyle({ ...song, sound: 'nylon guitar (soft) in G minor at 90 bpm.' })).toBe('nylon guitar (soft) in G minor at 90 bpm.');
    expect(sunoStyle({ ...song, sound: 'a, '.repeat(333) }).length).toBeLessThanOrEqual(1000);
  });
  it('a verse that is not written yet does not go to Suno; an instrumental part does', () => {
    const song = setSectionChart(read('[Verse 1]\n\n[Solo]\n\n[Chorus]\nLa').song, 'id0', {});
    expect(sunoLyrics(song)).toBe('[Solo]\n\n[Chorus]\nLa');
    expect(toLyrics(song)).toBe('[Chorus]\nLa');
  });
});

describe('ChordPro', () => {
  it('reads a file from another app', () => {
    const { song, format, skipped } = read(`# a comment
{t: Swing Low}
{st: Trad.}
{key: Em}
{tempo: 72}
{time: 6/8}
{capo: 2}
{define: Cadd9 base-fret 1 frets x 3 2 0 3 3}
{define: Bm base-fret 2 frets x 1 3 3 2 1 fingers 1 1 3 4 2 1}
{c: Verse 1}
Swing [D]low, sweet [G]chari[D]ot

{soc}
[D][G]Coming for to [*softly]carry
{eoc}
{chorus}
{sot}
e|---0---|
{eot}
{start_of_bridge: label="Middle 8"}
[Xyz]Over
{end_of_bridge}`);
    expect(format).toBe('chordpro');
    expect(skipped).toEqual(['tab']);
    expect(song).toMatchObject({ title: 'Swing Low', writer: 'Trad.', key: 'E minor', bpm: 72, meter: '6/8', capo: 2, shapes: { Cadd9: [null, 3, 2, 0, 3, 3], Bm: [null, 2, 4, 4, 3, 2] } });
    expect(parts(song)).toEqual(['Verse 1', 'Chorus', 'Chorus', 'Middle 8']);
    const [verse, chorus, bridge] = Object.values(song.sections);
    expect([verse!.lines[0]!.text, at(verse!.lines[0]!.chords)]).toEqual(['Swing low, sweet chariot', ['D@6', 'G@17', 'D@22']]);
    expect([chorus!.lines[0]!.text, at(chorus!.lines[0]!.chords)]).toEqual([' Coming for to carry', ['D@0', 'G@1']]);
    expect(bridge!.lines[0]!.text).toBe('[Xyz]Over');
  });
  it('keeps two chords on one letter, with every word', () => {
    const l = readInlineChords('wo[G][D]rd [Em][C]', false, counter());
    expect(l.chords.map((c) => c.symbol)).toEqual(['G', 'D', 'Em', 'C']);
    expect(new Set(l.chords.map((c) => c.offset)).size).toBe(4);
    expect(l.text.replace(/ /g, '')).toBe('word');
  });
  it('writes the chart fields and reads them back', () => {
    let s: Song = setSongInfo({ ...paperPlanets(), sound: 'Line one\nline \\n two', players: [{ instrument: 'bass', name: 'Jo' }, { instrument: 'drums', qualities: 'dry' }] }, { capo: 3, meter: '4/4', writer: 'Matt Johnson', copyright: '2027', playNote: 'Slow' });
    s = setSectionChart(s, 'ch', { bars: [{ bars: [[{ symbol: 'G' }], [{ symbol: 'C', beats: 3 }, { symbol: 'D', beats: 1 }]], repeat: 3 }], playNote: 'Chorus' });
    s = { ...setStartTime(s, 'o2', 63.5), shapes: { 'D/F#': [2, null, 0, 2, 3, 2], Bm: [null, 2, 4, 4, 3, 2], A7: [null, 12, 14, 12, 14, 12] } };
    const text = toChordPro(s);
    expect(text).toContain('{start_of_grid: Chorus}\n|: G . . . | C . . D :| x3\n{end_of_grid}\n{start_of_chorus: Chorus}\n{comment: Chorus}');
    expect(text).toContain('{define: A7 base-fret 12 frets x 1 3 1 3 1}');
    expect(heard(read(text).song)).toEqual(heard(s));
  });
  it('a round trip keeps every word, chord and detail (R2)', () => {
    const bars = array(
      record({
        bars: array(constantFrom<Bar>([{ symbol: 'G' }], [{ symbol: 'G', beats: 2 }, { symbol: 'D', beats: 2 }], [{ symbol: 'Em' }, { symbol: 'C' }]), { minLength: 1, maxLength: 4 }),
        repeat: option(integer({ min: 2, max: 9 }), { nil: undefined }),
      }),
      { maxLength: 2 },
    );
    assert(
      property(songArb, option(integer({ min: 1, max: 11 }), { nil: null }), bars, boolean(), option(integer({ min: 0, max: 600 }), { nil: null }), (base, capo, rows, note, start) => {
        let s = setSongInfo(base, { capo });
        s = setSectionChart(s, 's0', { bars: rows, playNote: note ? 'Easy' : null });
        s = setStartTime(s, 'o0', start);
        expect(heard(read(toChordPro(s)).song)).toEqual({ ...heard(s), title: displayTitle(s).replace(/\s+/g, ' ') });
      }),
      { numRuns: 400 },
    );
  });
});

describe('words are never lost in silence', () => {
  const TRICKY = ['{oh yeah}', '# 1 in my heart', '#1', '| G | C |', 'C', 'Am G', 'A', '[Break] now', '[Chorus]', 'back\\slash {a} [b] | c', '{title: no}', '{x_vv_line: |no}', '\\( \\)', 'Verse 1', 'plain words'];
  const withLines = (lines: string[], chord: boolean): Song => {
    const { song } = read('[Verse 1]\nx');
    const id = song.arrangement[0]!.sectionId;
    const rows = lines.map((text, i) => ({ id: `t${i}`, text, chords: chord ? [{ id: `c${i}`, symbol: 'G', offset: Math.min(1, text.length) }] : [] }));
    return { ...song, title: 'T', sections: { [id]: { ...song.sections[id]!, lines: rows } } };
  };
  it('a lyric that looks like ChordPro comes back the same', () => {
    assert(
      property(array(constantFrom(...TRICKY), { minLength: 1, maxLength: 5 }), boolean(), (lines, chord) => {
        const s = withLines(lines, chord);
        expect(heard(read(toChordPro(s)).song)).toEqual(heard(s));
      }),
      { numRuns: 300 },
    );
    expect(toChordPro(withLines(['plain words'], true))).not.toContain('x_vv_line');
  });
  it('words in braces are words, and do not make a text ChordPro', () => {
    const { song, format } = read('[Verse 1]\nHey\n{oh yeah}');
    expect(format).toBe('tags');
    expect(words(song)).toEqual([['Hey', '{oh yeah}']]);
  });
  it('a style on one line does not take the lyrics under it', () => {
    const { song } = read('Style: warm folk\nPorch light burning low\nMoths around the door');
    expect([song.sound, words(song)]).toEqual(['warm folk', [['Porch light burning low', 'Moths around the door']]]);
    expect(read('Style: warm folk\nslow\n\nLyrics:\nHey').song).toMatchObject({ sound: 'warm folk\nslow' });
  });
  it('a lyric that starts like a detail stays a lyric', () => {
    expect(words(read('Time: it waits for no one\nKey: to my heart').song)).toEqual([['Time: it waits for no one', 'Key: to my heart']]);
  });
  it('says what it cut', () => {
    expect(read(`{title: T}\n{comment: ${'a '.repeat(150)}}\n{composer: ${'b'.repeat(130)}}\nHey`).skipped.sort()).toEqual(['credits', 'notes']);
    expect(read('Style: one\nHey', { sound: 'two' }).skipped).toEqual(['style']);
    expect(read('a'.repeat(1001)).skipped).toEqual(['text']);
  });
  it('a part with only a note or a start time goes out and comes back', () => {
    let s = read('[Solo]\n\n[Verse 1]\nHey').song;
    s = setStartTime(setSectionChart(s, s.arrangement[0]!.sectionId, { playNote: 'Ring out' }), s.arrangement[0]!.id, 12);
    expect(parts(read(toChordPro(s)).song)).toEqual(['Solo', 'Verse 1']);
    expect(heard(read(toChordPro(s)).song)).toEqual(heard(s));
  });
});

describe('chords over lyrics, and plain lyrics', () => {
  it('reads a lead sheet as text: bars, beats, times and chords over words', () => {
    const { song } = read(`Title: Thunderstorms in a Drawer
Key: G
Capo: 3

GUITAR OPENING   0:00.7
| Cadd9 | Cadd9 | Em7(2) D(2) |
| Cadd9 | Cadd9 |

VERSE 1   0:23.4
| Em7 | Em7(2) D/F#(2) |
| Cadd9 | Cadd9(2) D(2) |  x2*
Cadd9
Seven umbrellas by the door
Em7                                    D/F#
Dry the thunder off the cat

CHORUS   1:03.0
Em7       D/F#          Cadd9
I keep my thunderstorms in a drawer`);
    expect(song).toMatchObject({ title: 'Thunderstorms in a Drawer', key: 'G major', capo: 3 });
    expect(parts(song)).toEqual(['Guitar Opening', 'Verse 1', 'Chorus']);
    expect(song.arrangement.map((o) => o.startsAt)).toEqual([0.7, 23.4, 63]);
    const [opening, verse, chorus] = Object.values(song.sections);
    expect(opening!.bars).toHaveLength(2);
    expect(opening!.bars![0]!.bars[2]).toEqual([{ symbol: 'Em7', beats: 2 }, { symbol: 'D', beats: 2 }]);
    expect(verse!.bars![1]!.repeat).toBe(2);
    expect(verse!.lines.map((l) => [l.text.trimEnd(), at(l.chords)])).toEqual([['Seven umbrellas by the door', ['Cadd9@0']], ['Dry the thunder off the cat', ['Em7@0', 'D/F#@39']]]);
    expect(at(chorus!.lines[0]!.chords)).toEqual(['Em7@0', 'D/F#@10', 'Cadd9@24']);
  });
  it('plain lyrics: each block is a verse, and the block that comes again is the chorus', () => {
    const { song, format } = read('One line\nTwo line\n\nHey now\n\nOne line\nTwo line');
    expect(format).toBe('lyrics');
    expect(parts(song)).toEqual(['Chorus', 'Verse 1', 'Chorus']);
    expect(words(song)[1]).toEqual(['Hey now']);
  });
  it('does not take words for chords or labels', () => {
    const { song } = read('A\nAm I the one\nBridge over water\nAdd it up | down');
    expect(words(song)).toEqual([['A', 'Am I the one', 'Bridge over water', 'Add it up | down']]);
  });
  it('empty text gives a blank song, and junk never throws', () => {
    expect(words(read('').song)).toEqual([['']]);
    for (const t of ['{', '{}', '[', '[]', '|', '||||', '{start_of_grid}', '{chorus}', '{define: x}', '[Verse', '\u0000', '{meta:}', '{__proto__: 1}', '{x_vv_start: NaN}', '[__proto__]\nhi']) expect(() => read(t)).not.toThrow();
  });
  it('a long line of junk is fast', () => {
    const t0 = Date.now();
    for (const ch of ['[', '{', '|', 'A', ' ', 'A|', 'm', 'x2 ', 'verse ', '[G]']) read(ch.repeat(20000));
    for (const [a, b] of [['{a', 'x'], ['{define: x frets ', '}'], ['[a', ']'], ['a', '1:'], ['Style:', 'x']] as const) for (const mid of [' ', 'a ', '\t', ':']) read(a + mid.repeat(900) + b);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

it('reads keys as musicians write them', () => {
  expect(['G', 'Em', 'B♭', 'Db major', 'g# min', 'AM', 'Hm', 'C major blues'].map(readKey)).toEqual(['G major', 'E minor', 'Bb major', 'C# major', 'Ab minor', 'A major', '', '']);
});

describe('a chart with its plan in comments', () => {
  const { song, format, skipped } = read(COMMENT_CHART);
  const secs = song.arrangement.map((o) => song.sections[o.sectionId]!);
  it('has each part with its kind, its start time and its bars', () => {
    expect([format, skipped]).toEqual(['chordpro', []]);
    expect(secs.map((s, i) => [s.name, s.kind, song.arrangement[i]!.startsAt, s.bars!.reduce((n, r) => n + r.bars.length, 0), s.lines.filter((l) => l.text).length])).toEqual([
      ['Guitar opening', 'intro', 0.7, 5, 0],
      ['Intro', 'intro', 12.1, 5, 3],
      ['Verse 1', 'verse', 23.4, 10, 4],
      ['Verse 2', 'verse', 45.5, 8, 4],
      ['Chorus', 'chorus', 63, 8, 3],
      ['Instrumental break', 'custom', 80.4, 16, 0],
      ['Bridge', 'bridge', 115, 12, 4],
      ['Final Chorus', 'chorus', 140.5, 8, 3],
      ['Outro', 'outro', 157.5, 8, 0],
    ]);
    expect(secs[3]!.bars![0]!.bars[1]).toEqual([{ symbol: 'Cadd9', beats: 3 }, { symbol: 'D', beats: 1 }]);
    expect([secs[4]!.lines[0]!.text, at(secs[4]!.lines[0]!.chords)]).toEqual(['I keep my thunderstorms in a drawer', ['Em7@0', 'D/F#@10', 'Cadd9@24']]);
  });
  it('has the details, the notes and the copyright line', () => {
    expect(song).toMatchObject({ title: 'Thunderstorms in a Drawer', writer: 'A. Writer', key: 'G major', capo: 3, bpm: 110, meter: '4/4', playNote: 'Shapes in G. It sounds in Bb. Four beats in a bar.', copyright: '2026–2027 A. Writer. All rights reserved.' });
    expect(secs.map((s) => s.playNote).filter(Boolean)).toEqual(['Let the last G ring from 2:55.2.']);
  });
  it('the same song in standard ChordPro reads the same', () => {
    const { song: std } = read('{title: T}\n{time: 4/4}\n{start_of_intro}\n[G]Hey\n{end_of_intro}\n{start_of_grid: Solo}\n| G . D . | C . . . |\n{end_of_grid}\n{start_of_chorus}\nLa\n{end_of_chorus}\n{start_of_outro: Last words}\nBye\n{end_of_outro}');
    expect(std.arrangement.map((o) => { const s = std.sections[o.sectionId]!; return [s.name, s.kind, s.bars?.length ?? 0]; })).toEqual([['Intro', 'intro', 0], ['Solo', 'custom', 1], ['Chorus', 'chorus', 0], ['Last words', 'outro', 0]]);
  });
  it('goes out and comes back the same', () => {
    expect(heard(read(toChordPro(song)).song)).toEqual(heard(song));
  });
});

describe('a chorus is a chorus', () => {
  const LABELS = ['[Chorus]', '[Chorus 1]', '[CHORUS]', '[Final Chorus]', '[Chorus: soft vocals]', '(Chorus)', 'Chorus:', 'Chorus', '**Chorus**', '**Chorus:**', '**[Chorus]**', '## Chorus', 'Chorus (x2)', '[Chorus] (x2)', 'Chorus - soft', 'Chorus: soft vocals', '<Chorus>', '- Chorus -', 'Repeat Chorus', '\u200b[Chorus]', '[Chorus', '“Chorus”', '\\[Chorus\\]', 'CHORUS 2 – Full band', '{comment: Chorus}', '{c: Chorus | 1:03}', '{soc}'];
  it.each(LABELS)('%s', (label) => {
    for (const verse of ['[Verse 1]', 'Verse 1:', '**Verse 1**', '{comment: Verse 1}', '']) {
      const { song } = read(`${verse}\nOne line here\nTwo line here\n\n${label}\nLa la la`);
      expect(song.arrangement.map((o) => song.sections[o.sectionId]!.kind), verse).toEqual(['verse', 'chorus']);
      expect(words(song).flat().filter(Boolean), verse).toEqual(['One line here', 'Two line here', 'La la la']);
    }
  });
  it('words on the line of the label stay words, and a chorus with no words plays the one before', () => {
    expect(words(read('[Chorus] La la\nHey').song)).toEqual([['La la', 'Hey']]);
    expect(parts(read('[Chorus]\nLa\n\n[Verse 1]\nHey\n\n[Chorus] x2').song)).toEqual(['Chorus', 'Verse 1', 'Chorus', 'Chorus']);
  });
  it('with no labels, the block that comes again is the chorus, also with one new line', () => {
    const { song } = read('I walk\nI run\n\nOh oh\nStay here\nTonight\n\nI fall\nI rise\n\nOh, oh!\nStay here\nForever');
    expect(song.arrangement.map((o) => song.sections[o.sectionId]!.name)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus 2']);
    expect(parts(read('One\nTwo\n\nThree\nFour').song)).toEqual(['Verse 1', 'Verse 2']);
  });
  it('a lyric with the word in it is a lyric', () => {
    const t = ['The chorus sings', 'Bridge over water', 'Verse by verse we go', '(oh, the chorus)', 'Intro to love'];
    expect(words(read(`[Verse 1]\n${t.join('\n')}`).song)).toEqual([t]);
  });
});
