import { setSectionText, sectionText } from '../plain';
import { createSong } from '../song';
import type { Song } from '../types';
import { at, counter, line, section } from './fixtures';

function songWith(lines: ReturnType<typeof line>[]): Song {
  const s = createSong(0, counter('s'));
  const id = s.arrangement[0]!.sectionId;
  return { ...s, sections: { [id]: section(id, 'verse', 'Verse 1', lines) } };
}
const sid = (s: Song) => s.arrangement[0]!.sectionId;
const lines = (s: Song) => s.sections[sid(s)]!.lines;

describe('sectionText', () => {
  it('joins lines with a line break', () => {
    const s = songWith([line('a', 'one'), line('b', ''), line('c', 'three')]);
    expect(sectionText(s.sections[sid(s)]!)).toBe('one\n\nthree');
  });
});

describe('setSectionText', () => {
  it('round-trips the text it is given', () => {
    const s = songWith([line('a', 'one')]);
    const next = setSectionText(s, sid(s), 'first\nsecond\n\nfourth', counter('n'));
    expect(sectionText(next.sections[sid(s)]!)).toBe('first\nsecond\n\nfourth');
  });

  it('keeps ids and chords of lines that did not change', () => {
    const s = songWith([line('a', 'walk the line', [['G', 'walk']]), line('b', 'old'), line('c', 'and home', [['D', 'home']])]);
    const next = lines(setSectionText(s, sid(s), 'walk the line\nnew\nand home', counter('n')));
    expect(next.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(at(next[0]!.chords)).toEqual(['G@0']);
    expect(at(next[2]!.chords)).toEqual(['D@4']);
    expect(next[1]!.text).toBe('new');
  });

  it('re-anchors chords on the line being typed in', () => {
    const s = songWith([line('a', 'the line', [['G', 'line']])]);
    const next = lines(setSectionText(s, sid(s), 'oh the line', counter('n')));
    expect(next[0]!.id).toBe('a');
    expect(at(next[0]!.chords)).toEqual(['G@7']);
  });

  it('gives new lines new ids and keeps the lines around them', () => {
    const s = songWith([line('a', 'one'), line('b', 'two')]);
    const next = lines(setSectionText(s, sid(s), 'one\nin between\ntwo', counter('n')));
    expect(next.map((l) => [l.id, l.text])).toEqual([
      ['a', 'one'],
      ['n1', 'in between'],
      ['b', 'two'],
    ]);
  });

  it('drops removed lines and keeps at least one line', () => {
    const s = songWith([line('a', 'one'), line('b', 'two')]);
    expect(lines(setSectionText(s, sid(s), 'two', counter('n'))).map((l) => l.id)).toEqual(['b']);
    const empty = lines(setSectionText(s, sid(s), '', counter('n')));
    expect(empty).toHaveLength(1);
    expect(empty[0]!.text).toBe('');
  });

  it('accepts any line break', () => {
    const s = songWith([line('a', '')]);
    expect(lines(setSectionText(s, sid(s), 'a\r\nb\rc', counter('n'))).map((l) => l.text)).toEqual(['a', 'b', 'c']);
  });

  it('leaves the song alone for an unknown section and never mutates it', () => {
    const s = songWith([line('a', 'one')]);
    const copy = structuredClone(s);
    expect(setSectionText(s, 'nope', 'x')).toBe(s);
    setSectionText(s, sid(s), 'changed');
    expect(s).toEqual(copy);
  });
});
