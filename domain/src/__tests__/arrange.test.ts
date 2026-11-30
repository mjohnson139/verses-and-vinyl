import { deleteOccurrence, makeUnique, moveOccurrence } from '../arrange';
import { editLineText } from '../song';
import { counter, paperPlanets } from './fixtures';

const order = (s: ReturnType<typeof paperPlanets>) => s.arrangement.map((o) => o.id);

describe('moveOccurrence', () => {
  it('moves a part up or down one place', () => {
    expect(order(moveOccurrence(paperPlanets(), 'o2', 1))).toEqual(['o1', 'o3', 'o2', 'o4']);
    expect(order(moveOccurrence(paperPlanets(), 'o2', -1))).toEqual(['o2', 'o1', 'o3', 'o4']);
  });

  it('does nothing past either end or for an unknown id', () => {
    const s = paperPlanets();
    expect(moveOccurrence(s, 'o1', -1)).toBe(s);
    expect(moveOccurrence(s, 'o4', 1)).toBe(s);
    expect(moveOccurrence(s, 'nope', 1)).toBe(s);
  });
});

describe('deleteOccurrence', () => {
  it('removes one linked copy from the arrangement only; the content stays', () => {
    const r = deleteOccurrence(paperPlanets(), 'o4')!;
    expect(order(r.song)).toEqual(['o1', 'o2', 'o3']);
    expect(r.section?.name).toBe('Chorus');
    expect(r.othersLeft).toBe(1);
    expect(r.song.sections.ch).toEqual(paperPlanets().sections.ch);
  });

  it('keeps an unlinked section’s content too, so Undo can bring it back', () => {
    const r = deleteOccurrence(paperPlanets(), 'o3')!;
    expect(r.othersLeft).toBe(0);
    expect(r.song.sections.v2).toBeDefined();
    expect(r.song.arrangement.some((o) => o.sectionId === 'v2')).toBe(false);
  });

  it('focuses the part that took its place, or the new last part', () => {
    expect(deleteOccurrence(paperPlanets(), 'o2')!.focusId).toBe('o3');
    expect(deleteOccurrence(paperPlanets(), 'o4')!.focusId).toBe('o3');
  });

  it('focuses nothing when the last part is deleted', () => {
    let s = paperPlanets();
    for (const id of ['o1', 'o2', 'o3']) s = deleteOccurrence(s, id)!.song;
    expect(deleteOccurrence(s, 'o4')!.focusId).toBeNull();
  });

  it('returns null for an unknown id', () => {
    expect(deleteOccurrence(paperPlanets(), 'nope')).toBeNull();
  });

  it('still deletes an occurrence whose section is missing', () => {
    const s = paperPlanets();
    s.arrangement.push({ id: 'o5', sectionId: 'gone' });
    const r = deleteOccurrence(s, 'o5')!;
    expect(r.section).toBeNull();
    expect(order(r.song)).toEqual(['o1', 'o2', 'o3', 'o4']);
  });
});

describe('makeUnique', () => {
  it('gives the occurrence its own copy with new line and chord ids, keeping the occurrence id', () => {
    const s = paperPlanets();
    const r = makeUnique(s, 'o4', counter('n'))!;
    const copy = r.song.sections[r.sectionId]!;
    expect(r.song.arrangement[3]).toEqual({ id: 'o4', sectionId: r.sectionId });
    expect(r.song.arrangement[1]).toEqual({ id: 'o2', sectionId: 'ch' });
    expect(copy.kind).toBe('chorus');
    expect(copy.lines.map((l) => l.text)).toEqual(s.sections.ch!.lines.map((l) => l.text));
    expect(copy.lines.map((l) => l.chords.map((c) => [c.symbol, c.offset]))).toEqual(
      s.sections.ch!.lines.map((l) => l.chords.map((c) => [c.symbol, c.offset])),
    );
    const oldIds = new Set(s.sections.ch!.lines.flatMap((l) => [l.id, ...l.chords.map((c) => c.id)]));
    const newIds = copy.lines.flatMap((l) => [l.id, ...l.chords.map((c) => c.id)]);
    expect(newIds.some((id) => oldIds.has(id))).toBe(false);
  });

  it('names the last copy "Last Chorus"', () => {
    const r = makeUnique(paperPlanets(), 'o4', counter('n'))!;
    expect(r.song.sections[r.sectionId]!.name).toBe('Last Chorus');
  });

  it('names an earlier copy "Chorus (variation)" when a later one still plays the original', () => {
    const r = makeUnique(paperPlanets(), 'o2', counter('n'))!;
    expect(r.song.sections[r.sectionId]!.name).toBe('Chorus (variation)');
  });

  it('edits in the unique copy stay there', () => {
    const r = makeUnique(paperPlanets(), 'o4', counter('n'))!;
    const copy = r.song.sections[r.sectionId]!;
    const edited = editLineText(r.song, copy.id, copy.lines[0]!.id, 'Brand new words').song;
    expect(edited.sections.ch!.lines[0]!.text).toBe('Paper planets on my ceiling');
    expect(edited.sections[copy.id]!.lines[0]!.text).toBe('Brand new words');
  });

  it('leaves a section played once as it is', () => {
    const s = paperPlanets();
    expect(makeUnique(s, 'o1', counter('n'))).toEqual({ song: s, sectionId: 'v1' });
  });

  it('returns null for an unknown occurrence or a missing section', () => {
    expect(makeUnique(paperPlanets(), 'nope', counter('n'))).toBeNull();
    const s = paperPlanets();
    s.arrangement.push({ id: 'o5', sectionId: 'gone' });
    expect(makeUnique(s, 'o5', counter('n'))).toBeNull();
  });
});
