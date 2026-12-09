import { chordSheetHtml, PRINT_COLUMNS } from '../chordSheetHtml';
import { paperPlanets, line } from './fixtures';

describe('chordSheetHtml', () => {
  it('escapes HTML in the title, section name and lyrics', () => {
    const song = paperPlanets();
    song.title = '<b>"Hi" & bye</b>';
    song.sections.v1!.name = '<i>Verse</i>';
    song.sections.v1!.lines = [line('a', '<script>alert("x")</script> & more', [['G']])];
    const html = chordSheetHtml(song);
    expect(html).toContain('<h1>&lt;b&gt;&quot;Hi&quot; &amp; bye&lt;/b&gt;</h1>');
    expect(html).toContain('<h2>&lt;i&gt;Verse&lt;/i&gt;</h2>');
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; more');
  });

  it('has each section label in play order', () => {
    const labels = [...chordSheetHtml(paperPlanets()).matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);
    expect(labels).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
  });

  it('writes a chord row above a lyric row', () => {
    expect(chordSheetHtml(paperPlanets())).toContain(
      '<div class="chords">G                       Em</div><div class="lyric">Streetlights hum like a radio song</div>',
    );
  });

  it('shows the key and tempo line only when set', () => {
    expect(chordSheetHtml(paperPlanets())).toContain('Key of G major · 92 bpm');
    const song = paperPlanets();
    song.key = undefined;
    song.bpm = null;
    expect(chordSheetHtml(song)).not.toContain('class="meta"');
  });

  it('wraps at PRINT_COLUMNS', () => {
    const song = paperPlanets();
    song.sections.v1!.lines = [line('a', 'word '.repeat(40))];
    const lyrics = [...chordSheetHtml(song).matchAll(/class="lyric">(.*?)</g)].map((m) => m[1] as string);
    expect(Math.max(...lyrics.map((l) => l.length))).toBeLessThanOrEqual(PRINT_COLUMNS);
  });

  it('has no script and no web address', () => {
    const html = chordSheetHtml(paperPlanets());
    expect(html).not.toContain('<script');
    expect(html).not.toContain('http');
  });
});
