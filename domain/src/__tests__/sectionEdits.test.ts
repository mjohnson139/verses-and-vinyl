import { SECTION_NAME_MAX, addLine, renameSection, updateLines } from '../song';
import { counter, paperPlanets } from './fixtures';

describe('renameSection', () => {
  it('trims and sets the name', () => {
    expect(renameSection(paperPlanets(), 'v2', '  Verse Two ').sections.v2!.name).toBe('Verse Two');
  });
  it('cuts to 40 code points without splitting an emoji', () => {
    const name = renameSection(paperPlanets(), 'v2', '🎵'.repeat(60)).sections.v2!.name;
    expect(Array.from(name)).toHaveLength(SECTION_NAME_MAX);
  });
  it('keeps the same song for an empty name, an unknown section or no change', () => {
    const s = paperPlanets();
    expect(renameSection(s, 'v2', '   ')).toBe(s);
    expect(renameSection(s, 'nope', 'x')).toBe(s);
    expect(renameSection(s, 'v2', 'Verse 2')).toBe(s);
  });
});

describe('addLine', () => {
  it('adds an empty line at the end', () => {
    const r = addLine(paperPlanets(), 'v1', undefined, '', counter('n'))!;
    const lines = r.song.sections.v1!.lines;
    expect(lines.map((l) => l.id)).toEqual(['v1a', 'v1b', 'n1']);
    expect(r.lineId).toBe('n1');
  });
  it('adds a line with text after a given line', () => {
    const r = addLine(paperPlanets(), 'v1', 'v1a', 'new words', counter('n'))!;
    expect(r.song.sections.v1!.lines.map((l) => l.text)).toEqual([expect.any(String), 'new words', expect.any(String)]);
  });
  it('makes several lines from text with a line break and returns the last id', () => {
    const r = addLine(paperPlanets(), 'v1', 'v1b', 'a\nb', counter('n'))!;
    expect(r.song.sections.v1!.lines.slice(2).map((l) => l.text)).toEqual(['a', 'b']);
    expect(r.lineId).toBe(r.song.sections.v1!.lines[3]!.id);
  });
  it('returns null for a missing section or line', () => {
    expect(addLine(paperPlanets(), 'nope', undefined)).toBeNull();
    expect(addLine(paperPlanets(), 'v1', 'nope')).toBeNull();
  });
});

describe('ids that are names on every object', () => {
  it.each(['constructor', '__proto__', 'toString'])('treats "%s" as a missing section', (id) => {
    const s = paperPlanets();
    expect(renameSection(s, id, 'x')).toBe(s);
    expect(addLine(s, id, undefined, '', counter('n'))).toBeNull();
    expect(updateLines(s, id, () => [])).toBe(s);
  });
});
