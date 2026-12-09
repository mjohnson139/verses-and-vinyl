import { describe, expect, it } from 'vitest';
import { DOCS_MONOSPACE_COLUMNS, docsMonospaceHtml, docsTableHtml, lineSegments } from '../docsHtml';
import { line, paperPlanets } from './fixtures';
import type { Song } from '../types';

const nasty = (): Song => {
  const song = paperPlanets();
  song.title = `<b>"Hi" & 'bye'</b>`;
  song.sections.v1!.name = '<i>Verse</i>';
  song.sections.v1!.lines = [line('a', `<script>x</script> & "q" it's`, [['G']])];
  return song;
};
const headings = (html: string) => [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);

describe('docsMonospaceHtml', () => {
  it('keeps title, key, bpm and section headings in play order', () => {
    const html = docsMonospaceHtml(paperPlanets());
    expect(html).toContain('<h1>Paper Planets</h1>');
    expect(html).toContain('Key of G major · 92 bpm');
    expect(headings(html)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  });

  it('escapes <, &, and quotes', () => {
    const html = docsMonospaceHtml(nasty());
    expect(html).toContain('<h1>&lt;b&gt;&quot;Hi&quot; &amp; &#39;bye&#39;&lt;/b&gt;</h1>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;&nbsp;&amp;&nbsp;&quot;q&quot;&nbsp;it&#39;s');
    expect(html).not.toContain('<script');
  });

  it('writes spaces as &nbsp; and never relies on white-space: pre', () => {
    const html = docsMonospaceHtml(paperPlanets());
    expect(html).not.toContain('white-space');
    const rows = [...html.matchAll(/<p style="margin:0;font-family[^>]*>(.*?)<\/p>/g)].map((m) => m[1] as string);
    expect(rows.some((r) => / /.test(r))).toBe(false);
  });

  it('puts a chord row over its lyric row in a monospace font, with chords over their letters', () => {
    const html = docsMonospaceHtml(paperPlanets());
    expect(html).toContain("font-family:'Courier New', 'Roboto Mono', monospace");
    const rows = [...html.matchAll(/<p style="margin:0;[^>]*>(.*?)<\/p>/g)].map((m) => (m[1] as string).replaceAll('&nbsp;', ' '));
    const i = rows.indexOf('Streetlights hum like a radio song');
    const chords = rows[i - 1] as string;
    expect(chords.indexOf('Em')).toBe('Streetlights hum like a '.length);
    expect(chords.indexOf('G')).toBe(0);
  });

  it('wraps long lines at the column count', () => {
    const song = paperPlanets();
    song.sections.v1!.lines = [line('a', 'word '.repeat(40), [['G'], ['D', 'word', 0]])];
    const rows = [...docsMonospaceHtml(song).matchAll(/<p style="margin:0;[^>]*>(.*?)<\/p>/g)].map((m) => (m[1] as string).replaceAll('&nbsp;', ' '));
    expect(DOCS_MONOSPACE_COLUMNS).toBe(68);
    expect(Math.max(...rows.map((r) => r.length))).toBeLessThanOrEqual(DOCS_MONOSPACE_COLUMNS);
  });

  it('keeps an empty line as an empty paragraph', () => {
    const song = paperPlanets();
    song.sections.v1!.lines.push(line('b', ''), line('c', 'after'));
    expect(docsMonospaceHtml(song)).toContain('color:#2A1438">&nbsp;</p>');
  });
});

describe('lineSegments', () => {
  const l = (text: string, chords: [string, number][]) => ({ id: 'l', text, chords: chords.map(([symbol, offset], i) => ({ id: `c${i}`, symbol, offset })) });

  it('cuts the lyric at each chord offset', () => {
    expect(lineSegments(l('hello world', [['G', 0], ['D', 6]]))).toEqual([
      { chord: 'G', lyric: 'hello ' },
      { chord: 'D', lyric: 'world' },
    ]);
  });

  it('gives text before the first chord an empty chord', () => {
    expect(lineSegments(l('hello world', [['D', 6]]))).toEqual([
      { chord: '', lyric: 'hello ' },
      { chord: 'D', lyric: 'world' },
    ]);
  });

  it('gives a chord after the last letter an empty lyric', () => {
    expect(lineSegments(l('la', [['G', 0], ['C', 2]]))).toEqual([
      { chord: 'G', lyric: 'la' },
      { chord: 'C', lyric: '' },
    ]);
  });

  it('keeps the whole lyric for a line with no chords, and one empty cell for an empty line', () => {
    expect(lineSegments(l('la la', []))).toEqual([{ chord: '', lyric: 'la la' }]);
    expect(lineSegments(l('', []))).toEqual([{ chord: '', lyric: '' }]);
  });

  it('loses no lyric text', () => {
    const segs = lineSegments(l('one two three', [['A', 4], ['B', 8], ['C', 13]]));
    expect(segs.map((s) => s.lyric).join('')).toBe('one two three');
  });
});

describe('docsTableHtml', () => {
  it('keeps title, key, bpm and section headings in play order', () => {
    const html = docsTableHtml(paperPlanets());
    expect(html).toContain('<h1>Paper Planets</h1>');
    expect(html).toContain('Key of G major · 92 bpm');
    expect(headings(html)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  });

  it('writes a two-row, borderless table per line, chords on the top row', () => {
    const html = docsTableHtml(paperPlanets());
    expect(html).toContain('border:none');
    expect(html).not.toMatch(/border:\s*1/);
    const first = html.match(/<table[^>]*>(.*?)<\/table>/s)![1] as string;
    const rows = [...first.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => m[1] as string);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('>G</td>');
    expect(rows[0]).toContain('>Em</td>');
    expect(rows[1]).toContain('>Streetlights hum like a </td>'.replace(' </td>', '&nbsp;</td>'));
    expect(first).not.toContain('Courier');
  });

  it('has the same number of cells in the chord row and the lyric row', () => {
    for (const t of docsTableHtml(paperPlanets()).matchAll(/<table[^>]*>(.*?)<\/table>/gs)) {
      const [a, b] = [...(t[1] as string).matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => (m[1] as string).split('<td').length);
      expect(a).toBe(b);
    }
  });

  it('escapes <, &, and quotes', () => {
    const html = docsTableHtml(nasty());
    expect(html).toContain('<h1>&lt;b&gt;&quot;Hi&quot; &amp; &#39;bye&#39;&lt;/b&gt;</h1>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot; it&#39;s');
    expect(html).not.toContain('<script');
  });
});
