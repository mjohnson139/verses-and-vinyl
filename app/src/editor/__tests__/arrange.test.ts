import { createSong } from '@verses-and-vinyl/domain';
import type { IdFactory, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { arrangeRows, deleteInArrange, deleteMessage, moveInArrange } from '../arrange';
import { fromBar } from '../sections';
import { typeText } from '../lineEdit';

function counter(): IdFactory {
  let n = 0;
  return () => `n${++n}`;
}

/** Verse 1 (with words), Chorus, Chorus (linked copy), Bridge. */
function song(): Song {
  const ids = counter();
  let s = createSong(0, ids);
  const verse = s.arrangement[0]!;
  const line = s.sections[verse.sectionId]!.lines[0]!;
  s = typeText(s, verse.sectionId, line.id, 'First words').song;
  s = fromBar(s, 'chorus', ids).song;
  s = fromBar(s, 'chorus', ids).song;
  return fromBar(s, 'bridge', ids).song;
}

describe('arrangeRows', () => {
  it('lists the parts in play order with number, name, linked and first line', () => {
    const rows = arrangeRows(song());
    expect(rows.map((r) => [r.number, r.name, r.linked, r.firstLine])).toEqual([
      [1, 'Verse 1', false, 'First words'],
      [2, 'Chorus', true, 'Empty'],
      [3, 'Chorus', true, 'Empty'],
      [4, 'Bridge', false, 'Empty'],
    ]);
  });

  it('can not move the first part up or the last part down', () => {
    const rows = arrangeRows(song());
    expect(rows.map((r) => r.canUp)).toEqual([false, true, true, true]);
    expect(rows.map((r) => r.canDown)).toEqual([true, true, true, false]);
  });

  it('skips blank lines when it picks the first line', () => {
    const s = song();
    const sec = s.sections[s.arrangement[0]!.sectionId]!;
    const withBlank = { ...s, sections: { ...s.sections, [sec.id]: { ...sec, lines: [{ ...sec.lines[0]!, text: '  ' }, { ...sec.lines[0]!, id: 'x', text: 'Second' }] } } };
    expect(arrangeRows(withBlank)[0]!.firstLine).toBe('Second');
  });

  it('is empty when no part is left', () => {
    expect(arrangeRows({ ...song(), arrangement: [] })).toEqual([]);
  });
});

describe('moveInArrange', () => {
  it('moves a part and keeps it highlighted', () => {
    const s = song();
    const id = s.arrangement[0]!.id;
    const r = moveInArrange(s, id, 1);
    expect(r.song.arrangement[1]!.id).toBe(id);
    expect(r.focus).toBe(id);
    expect(r.message).toBeNull();
  });
});

describe('deleteInArrange', () => {
  it('says the other copies stay when a linked copy goes, and keeps their words', () => {
    const s = song();
    const copy = s.arrangement[1]!;
    const r = deleteInArrange(s, copy.id)!;
    expect(r.message).toBe('Removed one Chorus. The other copies stay.');
    expect(r.song.sections[copy.sectionId]).toBe(s.sections[copy.sectionId]);
    expect(r.focus).toBe(s.arrangement[2]!.id);
  });

  it('says Deleted when it was the last copy, and highlights the previous part when the last goes', () => {
    const s = song();
    const bridge = s.arrangement[3]!;
    const r = deleteInArrange(s, bridge.id)!;
    expect(r.message).toBe('Deleted Bridge');
    expect(r.focus).toBe(s.arrangement[2]!.id);
  });

  it('highlights nothing once every part is gone', () => {
    const one = { ...song(), arrangement: song().arrangement.slice(0, 1) };
    expect(deleteInArrange(one, one.arrangement[0]!.id)!.focus).toBeNull();
  });

  it('does nothing for an unknown part', () => {
    expect(deleteInArrange(song(), 'nope')).toBeNull();
  });
});

describe('deleteMessage', () => {
  it('uses the prototype copy', () => {
    expect(deleteMessage('Verse 2', 0)).toBe('Deleted Verse 2');
    expect(deleteMessage('Verse 2', 2)).toBe('Removed one Verse 2. The other copies stay.');
  });
});
