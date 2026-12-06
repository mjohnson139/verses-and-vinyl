import { chordProBlocks, chordProLine, lyricBlocks, toChordPro, toLyrics } from '../export';
import { addSection, createSong } from '../song';
import { counter, line, paperPlanets, section } from './fixtures';

describe('toLyrics', () => {
  it('writes each section in play order with a [label], repeats written out', () => {
    expect(toLyrics(paperPlanets())).toBe(
      [
        '[Verse 1]',
        'Streetlights hum like a radio song',
        "I've been humming it all night long",
        '',
        '[Chorus]',
        'Paper planets on my ceiling',
        'Glow-in-the-dark kind of feeling',
        "I'll keep spinning 'til the morning",
        '',
        '[Verse 2]',
        'Notebook margins full of your name',
        'Scribbled it out, still reads the same',
        '',
        '[Chorus]',
        'Paper planets on my ceiling',
        'Glow-in-the-dark kind of feeling',
        "I'll keep spinning 'til the morning",
      ].join('\n'),
    );
  });

  it('drops blank lines, empty sections and chords, and trims each line', () => {
    const s = paperPlanets();
    s.sections.v1!.lines = [line('a', '  first  ', [['G']]), line('b', '   '), line('c', 'second')];
    const empty = addSection(s, 'bridge', counter('n')).song;
    expect(toLyrics(empty).split('\n').slice(0, 4)).toEqual(['[Verse 1]', 'first', 'second', '']);
    expect(toLyrics(empty)).not.toContain('[Bridge]');
  });

  it('is empty for a blank song', () => {
    expect(toLyrics(createSong(0, counter()))).toBe('');
  });
});

describe('chordProLine', () => {
  it('puts chords inline before their letters', () => {
    expect(chordProLine(line('a', "I've been humming it all night long", [['C'], ['Am', 'humming', 3], ['D', 'night']]))).toBe(
      "[C]I've been hum[Am]ming it all [D]night long",
    );
  });

  it('writes a chord after the last letter at the end, and trims trailing spaces', () => {
    const l = line('a', 'la la  ', [['G']]);
    l.chords[0]!.offset = 7;
    expect(chordProLine(l)).toBe('la la  [G]');
    expect(chordProLine(line('b', 'la la  '))).toBe('la la');
  });

  it('strips brackets from symbols so the output stays valid', () => {
    const l = { id: 'a', text: 'hey', chords: [{ id: 'c', symbol: '[G]', offset: 0 }] };
    expect(chordProLine(l)).toBe('[G]hey');
  });
});

describe('toChordPro', () => {
  it('writes the title, a block per occurrence and inline chords', () => {
    const out = toChordPro(paperPlanets());
    expect(out.split('\n').slice(0, 6)).toEqual([
      '{title: Paper Planets}',
      '',
      '{start_of_verse: Verse 1}',
      '[G]Streetlights hum like a [Em]radio song',
      "[C]I've been hum[Am]ming it all [D]night long",
      '{end_of_verse}',
    ]);
    expect(out.match(/\{start_of_chorus: Chorus\}/g)).toHaveLength(2);
    expect(out.endsWith('{end_of_chorus}')).toBe(true);
  });

  it('drops trailing blank lines but keeps blank lines inside a section', () => {
    const out = toChordPro(paperPlanets());
    expect(out).toContain('[C]Scribbled it out, still [D]reads the same\n{end_of_verse}');
    const s = paperPlanets();
    s.sections.v1!.lines = [line('a', 'one'), line('b', ''), line('c', 'two')];
    expect(toChordPro(s)).toContain('{start_of_verse: Verse 1}\none\n\ntwo\n{end_of_verse}');
  });

  it('keeps a line that has only a chord', () => {
    const s = paperPlanets();
    s.sections.v2!.lines = [line('a', '', [['G']])];
    expect(toChordPro(s)).toContain('{start_of_verse: Verse 2}\n[G]\n{end_of_verse}');
  });

  it('calls an untitled song "Untitled song" and leaves out empty sections', () => {
    const out = toChordPro(createSong(0, counter()));
    expect(out).toBe('{title: Untitled song}');
  });

  it('writes intro, outro and custom sections as verse blocks that keep their names', () => {
    const s = createSong(0, counter());
    s.sections = { i: section('i', 'intro', 'Intro', [line('a', 'ooh', [['G']])]), x: section('x', 'custom', 'Pre-chorus', [line('b', 'up')]) };
    s.arrangement = [
      { id: 'o1', sectionId: 'i' },
      { id: 'o2', sectionId: 'x' },
    ];
    expect(toChordPro(s)).toBe(
      ['{title: Untitled song}', '', '{start_of_verse: Intro}', '[G]ooh', '{end_of_verse}', '', '{start_of_verse: Pre-chorus}', 'up', '{end_of_verse}'].join(
        '\n',
      ),
    );
  });

  it('writes a bridge as a bridge block', () => {
    const s = createSong(0, counter());
    s.sections = { b: section('b', 'bridge', 'Bridge', [line('a', 'over')]) };
    s.arrangement = [{ id: 'o', sectionId: 'b' }];
    expect(toChordPro(s)).toContain('{start_of_bridge: Bridge}\nover\n{end_of_bridge}');
  });
});

describe('lyricBlocks and chordProBlocks', () => {
  it('give one block per section played, which join into the whole export', () => {
    const song = paperPlanets();
    const lyrics = lyricBlocks(song);
    expect(lyrics.map((b) => b.name)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
    expect(lyrics[1]!.text.startsWith('[Chorus]\nPaper planets on my ceiling')).toBe(true);
    expect(lyrics.map((b) => b.text).join('\n\n')).toBe(toLyrics(song));
    const cp = chordProBlocks(song);
    expect(cp).toHaveLength(4);
    expect(cp[1]!.text.startsWith('{start_of_chorus: Chorus}\n[C]Paper')).toBe(true);
    expect(toChordPro(song).endsWith(cp[3]!.text)).toBe(true);
  });
});
