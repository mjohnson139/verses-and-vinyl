import fc from 'fast-check';
import { leadSheet } from '../leadSheet';
import { barLines, leadSheetHtml, lyricRows } from '../leadSheetHtml';
import { textWidth } from '../textWidth';
import { chordSheet } from '../chordSheet';
import type { Song } from '../types';
import { harbourLights, line, paperPlanets } from './fixtures';

const pages = (html: string) => html.match(/<div class="page">/g)?.length ?? 0;
const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const texts = (html: string) => [...html.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => unescape(m[1]!));

describe('leadSheet', () => {
  it('writes the sections in play order, with repeats (R1)', () => {
    expect(leadSheet(paperPlanets()).sections.map((s) => s.name)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
    const heads = texts(leadSheetHtml(paperPlanets())).filter((t) => /^(VERSE|CHORUS)/.test(t));
    expect(heads).toEqual(['VERSE 1', 'CHORUS', 'VERSE 2', 'CHORUS']);
  });

  it('has the facts, the sounding key and the sounding chords (R9)', () => {
    const sheet = leadSheet(harbourLights());
    expect(sheet.facts).toEqual([
      { label: 'Key', value: 'Bb major (play in G)' }, { label: 'Tempo', value: '110 bpm' }, { label: 'Meter', value: '4/4' }, { label: 'Capo', value: '3' },
    ]);
    expect(sheet.chords.map((c) => `${c.symbol}=${c.concert}`)).toEqual(['Cadd9=Ebadd9', 'Em7=Gm7', 'D=F', 'D/F#=F/A', 'G=Bb']);
  });

  it('keeps a section with bars and no words, and leaves out an empty one', () => {
    const song = harbourLights();
    song.sections.br!.lines = [line('blank', '')];
    delete song.sections.out!.bars;
    expect(leadSheet(song).sections.at(-1)).toMatchObject({ name: 'Outro', bars: [], lines: [] });
    delete song.sections.out!.playNote;
    delete song.arrangement.at(-1)!.startsAt;
    const names = leadSheet(song).sections.map((s) => s.name);
    expect(names).toContain('Instrumental break');
    expect(names).not.toContain('Outro');
  });

  it("uses the song's own voicing before the app's", () => {
    const song = harbourLights();
    song.shapes = { G: [3, 2, 0, 0, 0, 3] };
    expect(leadSheet(song).chords.find((c) => c.symbol === 'G')!.shape).toEqual([3, 2, 0, 0, 0, 3]);
  });

  it('puts one copyright sign in front', () => {
    const shown = (copyright: string) => leadSheet({ ...harbourLights(), copyright }).copyright;
    expect(['2027 A. Songwriter', '© 2027 A.', '(c) 2027 A.', 'Copyright 2027 A.', ' '].map(shown)).toEqual(['© 2027 A. Songwriter', '© 2027 A.', '(c) 2027 A.', 'Copyright 2027 A.', '']);
  });

  it('leaves out what the song does not have', () => {
    const bare = leadSheet({ ...paperPlanets(), key: '', bpm: null });
    expect(bare).toMatchObject({ facts: [], legend: '', note: '', writer: '', players: [], sound: '' });
    expect(bare.chords.every((c) => c.concert === '')).toBe(true);
  });

  it('shows the time of each section only when it has one', () => {
    const song = harbourLights();
    delete song.arrangement[1]!.startsAt;
    expect(leadSheet(song).sections.slice(0, 3).map((s) => s.time)).toEqual(['0:00.7', '', '0:23.4']);
  });

  it('the plain chord sheet shows the bars of a section with no words', () => {
    const section = chordSheet(harbourLights()).sections.find((s) => s.name === 'Instrumental break')!;
    expect(section.rows[3]).toEqual({ chords: '', lyric: '| G | D/F# | Cadd9 | Cadd9 |' });
  });
});

describe('barLines', () => {
  it('writes split beats and repeats', () => {
    expect(barLines({ bars: [[{ symbol: 'Cadd9' }], [{ symbol: 'Cadd9', beats: 2 }, { symbol: 'D', beats: 2 }]], repeat: 2 })).toEqual(['| Cadd9 | Cadd9(2) D(2) | x2']);
  });
  it('cuts a long row between bars', () => {
    const rows = barLines({ bars: Array.from({ length: 12 }, () => [{ symbol: 'Cadd9' }]), repeat: 3 }, 40);
    expect(rows.every((r) => r.length <= 40 && r.startsWith('|'))).toBe(true);
    expect(rows.join('').match(/Cadd9/g)).toHaveLength(12);
    expect(rows.at(-1)).toContain('x3');
  });
});

describe('lyricRows', () => {
  const songLine = fc.tuple(fc.string({ unit: fc.constantFrom('a', 'i', 'W', 'é', ' ', ' ', '-', '界', '🎵'), maxLength: 90 }), fc.array(fc.tuple(fc.nat(90), fc.constantFrom('G', 'D/F#', 'Cadd9', 'Ebmaj7')), { maxLength: 8 }))
    .map(([text, chords]) => {
      const edges = [0];
      for (const c of text) edges.push(edges[edges.length - 1]! + c.length);
      return { id: 'l', text, chords: chords.map(([at, symbol], i) => ({ id: `c${i}`, symbol, offset: edges[at % edges.length]! })) };
    });

  it('loses no word and no chord, keeps each chord over its letter, and fits the column', () => {
    fc.assert(fc.property(songLine, (l) => {
      const rows = lyricRows(l, 240);
      const pieces = rows.flat();
      expect(pieces.map((p) => p.text).join('')).toBe(l.text);
      const sorted = l.chords.slice().sort((a, b) => a.offset - b.offset);
      expect(pieces.filter((p) => p.chord).map((p) => p.chord)).toEqual(sorted.map((c) => c.symbol));
      let at = 0;
      const found: number[] = [];
      for (const p of pieces) {
        if (p.chord) found.push(at);
        at += p.text.length;
      }
      expect(found).toEqual(sorted.map((c) => c.offset));
      for (const row of rows) {
        let chordEnd = -1;
        let textEnd = -1;
        for (const p of row) {
          expect(p.x).toBeGreaterThanOrEqual(textEnd - 0.01);
          if (p.chord) {
            expect(p.x).toBeGreaterThan(chordEnd);
            chordEnd = p.x + textWidth(p.chord, 8.5, true);
          }
          textEnd = p.x + textWidth(p.text.trimEnd(), 9.5);
          // Six chords or more on one letter can be wider than the column together, and a letter can't be cut.
          if (l.chords.every((c) => l.chords.filter((d) => d.offset === c.offset).length < 6)) expect(Math.max(textEnd, chordEnd)).toBeLessThanOrEqual(240.01);
        }
      }
    }), { numRuns: 300 });
  });
});

it('wraps a line of chords with no words', () => {
  const chords = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, symbol: 'Cadd9', offset: i * 3 }));
  const rows = lyricRows({ id: 'l', text: ' '.repeat(40), chords });
  expect(rows.length).toBeGreaterThan(1);
  expect(Math.max(...rows.flat().map((p) => p.x + textWidth(p.chord, 8.5, true)))).toBeLessThanOrEqual(253.5);
});

describe('leadSheetHtml', () => {
  it("prints a song the size of the owner's example on one page, with every part (R9)", () => {
    const html = leadSheetHtml(harbourLights());
    expect(pages(html)).toBe(1);
    const all = texts(html);
    for (const t of ['Harbour Lights', 'By A. Songwriter', 'KEY: Bb major (play in G)', 'TEMPO: 110 bpm', 'METER: 4/4', 'CAPO: 3', 'x32033', '2x0232',
      '| Cadd9 | Cadd9(2) D(2) | x2', '1:03', 'Keep the pulse when the rhythm gets thin.', '© 2027 A. Songwriter. All rights reserved.']) expect(all).toContain(t);
    expect(html.match(/class="diagram"/g)).toHaveLength(5);
  });

  it('puts a long song on more pages and loses nothing', () => {
    const song = harbourLights();
    song.arrangement = Array.from({ length: 5 }, (_, k) => song.arrangement.map((o) => ({ ...o, id: o.id + k }))).flat();
    const html = leadSheetHtml(song);
    expect(pages(html)).toBeGreaterThan(2);
    expect(texts(html).filter((t) => t === 'CHORUS')).toHaveLength(5);
    expect(texts(html).filter((t) => t === 'Slowly')).toHaveLength(10);
    expect(texts(html)).toContain(`Page 2 of ${pages(html)}`);
  });

  it('draws nothing under the page, even for a section with a very long bar map or note', () => {
    const song: Song = harbourLights();
    song.sections.br!.bars = Array.from({ length: 90 }, () => song.sections.br!.bars![0]!);
    song.sections.v1!.playNote = 'Play it softly. '.repeat(120);
    song.playNote = 'Count in. '.repeat(400);
    const ys = [...leadSheetHtml(song).matchAll(/<text [^>]* y="([\d.]+)"/g)].map((m) => +m[1]!);
    expect(Math.max(...ys)).toBeLessThanOrEqual(686);
  });

  it('adds the band and the Sound text when the song has them', () => {
    const all = texts(leadSheetHtml({ ...harbourLights(), players: [{ name: 'Nava', instrument: 'nylon guitar', qualities: 'warm' }], sound: 'late night waltz' }));
    expect(all).toEqual(expect.arrayContaining(['SOUND', 'Band: nylon guitar (warm)', 'late night waltz']));
  });

  it('escapes the song text, and has no script and no web request', () => {
    const song = harbourLights();
    song.title = '<script>x</script> & "y"';
    song.shapes = { Cadd9: [null, 3, 2, 0, 3, 3] };
    const html = leadSheetHtml(song);
    expect(html).not.toContain('<script');
    expect(html.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toContain('http');
  });

  it('makes a sheet for an empty song', () => {
    expect(pages(leadSheetHtml({ ...paperPlanets(), arrangement: [], sections: {} }))).toBe(1);
  });
});
