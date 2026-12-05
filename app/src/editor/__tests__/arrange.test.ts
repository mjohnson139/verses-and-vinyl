import { createSong } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { arrangeButtonLabel, arrangeLabels, arrangeRows, deleteAt, deleteMessage, moveAt } from '../arrange';
import { fromBar } from '../sections';

let n = 0;
const ids = () => `n${++n}`;

/** Verse 1, Chorus, Verse 2, Chorus (linked). */
function song(): Song {
  let s = createSong(0, ids);
  s = fromBar(s, 'chorus', ids).song;
  s = fromBar(s, 'verse', ids).song;
  s = fromBar(s, 'chorus', ids).song;
  return s;
}
const occ = (s: Song, i: number) => s.arrangement[i]!.id;
const names = (s: Song) => s.arrangement.map((o) => s.sections[o.sectionId]?.name);

describe('arrangeRows', () => {
  it('numbers parts in play order and links only the repeated chorus', () => {
    const rows = arrangeRows(song(), null);
    expect(rows.map((r) => [r.number, r.name, r.linked])).toEqual([
      [1, 'Verse 1', false],
      [2, 'Chorus', true],
      [3, 'Verse 2', false],
      [4, 'Chorus', true],
    ]);
  });

  it('shows the first line that has words, else Empty', () => {
    const s = song();
    const [v1, chorus] = [s.arrangement[0]!.sectionId, s.arrangement[1]!.sectionId];
    const line = (id: string, text: string) => ({ id, text, chords: [] });
    s.sections[v1] = { ...s.sections[v1]!, lines: [line('a', ''), line('b', '   '), line('c', ' Hello there'), line('d', 'later')] };
    s.sections[chorus] = { ...s.sections[chorus]!, lines: [line('e', ''), line('f', '  ')] };
    const rows = arrangeRows(s, null);
    expect(rows[0]!.firstLine).toBe(' Hello there');
    expect(rows[1]!.firstLine).toBe('Empty');
  });

  it('cannot move the first up or the last down', () => {
    const rows = arrangeRows(song(), null);
    expect(rows.map((r) => r.canMoveUp)).toEqual([false, true, true, true]);
    expect(rows.map((r) => r.canMoveDown)).toEqual([true, true, true, false]);
  });

  it('highlights only the focused part', () => {
    const s = song();
    expect(arrangeRows(s, occ(s, 2)).map((r) => r.highlighted)).toEqual([false, false, true, false]);
    expect(arrangeRows(s, null).some((r) => r.highlighted)).toBe(false);
  });

  it('skips a part whose section is missing and keeps later numbers', () => {
    const s = song();
    const sections = { ...s.sections };
    delete sections[s.arrangement[1]!.sectionId];
    const rows = arrangeRows({ ...s, sections, arrangement: s.arrangement.slice(0, 3) }, null);
    expect(rows.map((r) => r.number)).toEqual([1, 3]);
    expect(rows[1]!.canMoveUp).toBe(true);
  });
});

describe('labels', () => {
  it('match the prototype', () => {
    expect(arrangeLabels('Chorus')).toEqual({ up: 'Move Chorus up', down: 'Move Chorus down', del: 'Delete Chorus' });
    expect(arrangeButtonLabel('Chorus')).toBe('Move or delete Chorus');
  });
});

describe('moveAt', () => {
  it('moves a part and keeps it highlighted', () => {
    const s = song();
    const r = moveAt(s, occ(s, 2), -1);
    expect(names(r.song)).toEqual(['Verse 1', 'Verse 2', 'Chorus', 'Chorus']);
    expect(r.focusId).toBe(occ(s, 2));
  });

  it('returns the same song at either end', () => {
    const s = song();
    expect(moveAt(s, occ(s, 0), -1).song).toBe(s);
    expect(moveAt(s, occ(s, 3), 1).song).toBe(s);
  });
});

describe('deleteAt', () => {
  it('removes one linked copy and keeps the section', () => {
    const s = song();
    const r = deleteAt(s, occ(s, 3))!;
    expect(r.message).toBe('Removed one Chorus. The other copies stay.');
    expect(r.song.sections).toBe(s.sections);
    expect(names(r.song)).toEqual(['Verse 1', 'Chorus', 'Verse 2']);
  });

  it('deleting the last copy says Deleted and keeps the words', () => {
    const s = song();
    const r = deleteAt(s, occ(s, 2))!;
    expect(r.message).toBe('Deleted Verse 2');
    expect(r.song.sections[s.arrangement[2]!.sectionId]).toBe(s.sections[s.arrangement[2]!.sectionId]);
  });

  it('focuses the next part, the new last part, or nothing', () => {
    const s = song();
    expect(deleteAt(s, occ(s, 1))!.focusId).toBe(occ(s, 2));
    expect(deleteAt(s, occ(s, 3))!.focusId).toBe(occ(s, 2));
    const one = createSong(0, ids);
    expect(deleteAt(one, occ(one, 0))!.focusId).toBeNull();
  });

  it('returns null for an unknown id', () => {
    expect(deleteAt(song(), 'nope')).toBeNull();
  });

  it('calls a missing section "section"', () => {
    expect(deleteMessage('section', 0)).toBe('Deleted section');
    const s = song();
    const r = deleteAt({ ...s, sections: {} }, occ(s, 0))!;
    expect(r.message).toBe('Deleted section');
  });
});
