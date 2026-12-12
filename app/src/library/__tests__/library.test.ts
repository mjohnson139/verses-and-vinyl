import { createSong } from '@verses-and-vinyl/domain';
import { ago, coverLetter, coverStyle, deletedToast, leaveAction, librarySubtitle, removeEntry, rowMeta, sameEntries, upsertEntry } from '../library';

const e = (id: string, updatedAt: number, title = id) => ({ id, title, updatedAt });

describe('library list', () => {
  it('puts a saved song first and replaces its old row', () => {
    const list = [e('a', 3), e('b', 2)];
    expect(upsertEntry(list, { ...createSong(9), id: 'b', title: 'B!' }).map((x) => [x.id, x.title])).toEqual([
      ['b', 'B!'],
      ['a', 'a'],
    ]);
  });

  it('keeps the first line and the counts with the row', () => {
    const song = { ...createSong(9), id: 'b', title: 'B' };
    const sec = Object.values(song.sections)[0]!;
    sec.lines = [{ id: 'l', text: '  Paper planets ', chords: [{ id: 'c', symbol: 'G', offset: 0 }] }];
    expect(upsertEntry([], song)[0]).toEqual({ id: 'b', title: 'B', updatedAt: 9, firstLine: 'Paper planets', parts: 1, chords: 1 });
  });

  it('says parts, chords and time, or only the time for an old index row', () => {
    const now = 3 * 3600e3;
    expect(rowMeta({ ...e('a', now - 2 * 3600e3), parts: 3, chords: 5 }, now)).toBe('3 parts · 5 chords · 2 h ago');
    expect(rowMeta(e('a', now - 2 * 3600e3), now)).toBe('Edited 2 h ago');
  });

  it('removes a row and compares lists', () => {
    const list = [e('a', 3), e('b', 2)];
    expect(removeEntry(list, 'a')).toEqual([e('b', 2)]);
    expect(sameEntries(list, [e('a', 3), e('b', 2)])).toBe(true);
    expect(sameEntries(list, [e('a', 3), e('b', 2, 'renamed')])).toBe(false);
    expect(sameEntries(list, [e('a', 3)])).toBe(false);
    expect(sameEntries(list, [{ ...e('a', 3), firstLine: 'new' }, e('b', 2)])).toBe(false);
  });
});

describe('leaveAction', () => {
  const blank = createSong(0);
  it('keeps a song with words in it', () => {
    expect(leaveAction({ ...blank, title: 'Hi' }, false)).toBe('keep');
  });
  it('drops a blank song that was never written', () => {
    expect(leaveAction(blank, false)).toBe('drop');
  });
  it('deletes a blank song that was written, so it does not linger', () => {
    expect(leaveAction(blank, true)).toBe('delete');
  });
  it('counts a title of spaces as blank', () => {
    expect(leaveAction({ ...blank, title: '   ' }, true)).toBe('delete');
  });
});

describe('copy', () => {
  it('names the deleted song, or "Untitled song"', () => {
    expect(deletedToast({ title: ' Rain ' })).toBe('Deleted “Rain”');
    expect(deletedToast({ title: '' })).toBe('Deleted “Untitled song”');
  });

  it('says how long ago like the prototype', () => {
    const now = 10 * 86_400_000;
    expect(ago(now - 10_000, now)).toBe('just now');
    expect(ago(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(ago(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(ago(now - 30 * 3_600_000, now)).toBe('yesterday');
    expect(ago(now - 4 * 86_400_000, now)).toBe('4 days ago');
  });

  it('counts songs under the heading', () => {
    expect(librarySubtitle(0, 'saved')).toBe('saved on this device');
    expect(librarySubtitle(1, 'saved')).toBe('1 song · saved on this device');
    expect(librarySubtitle(3, 'saving')).toBe('3 songs · saving on this device…');
    expect(librarySubtitle(2, 'error')).toBe("2 songs · couldn't save. Will retry");
  });

  it('picks a cover letter and a steady color', () => {
    expect(coverLetter({ title: '  “rain” ' })).toBe('R');
    expect(coverLetter({ title: '' })).toBe('U');
    expect(coverLetter({ title: '♥♥' })).toBe('♪');
    expect(coverStyle('abc')).toEqual(coverStyle('abc'));
  });
});
