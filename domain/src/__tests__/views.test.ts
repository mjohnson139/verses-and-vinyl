import { describe, expect, it } from 'vitest';
import { DAY_MS, allSongs, newSongs, recentSongs, singleSongs, songsInView } from '../views';

/** Epic #136 R2: Recent and New with a fixed clock. */
const NOW = Date.UTC(2026, 11, 12, 12);
const e = (id: string, editedDaysAgo: number, madeDaysAgo?: number) => ({
  id,
  updatedAt: NOW - editedDaysAgo * DAY_MS,
  ...(madeDaysAgo === undefined ? {} : { createdAt: NOW - madeDaysAgo * DAY_MS }),
});
const entries = [e('old', 30, 400), e('today', 0, 100), e('week', 7, 8), e('edge', 14, 14), e('past', 14.01, 14.01), e('legacy', 3), e('ahead', -1, -1)];
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('views', () => {
  it('All songs: every song, newest edit first', () => {
    expect(ids(allSongs(entries))).toEqual(['ahead', 'today', 'legacy', 'week', 'edge', 'past', 'old']);
  });
  it('Recent: edited in the last 14 days, newest first', () => {
    expect(ids(recentSongs(entries, NOW))).toEqual(['ahead', 'today', 'legacy', 'week', 'edge']);
  });
  it('New: made in the last 14 days, newest first; an old row with no createdAt is left out', () => {
    expect(ids(newSongs(entries, NOW))).toEqual(['ahead', 'week', 'edge']);
  });
  it('breaks a tie by id, so the order is stable', () => {
    expect(ids(allSongs([e('b', 1), e('a', 1)]))).toEqual(['a', 'b']);
  });
  it('picks a view by name, and does not change its input', () => {
    const copy = [...entries];
    expect(songsInView('recent', entries, NOW)).toEqual(recentSongs(entries, NOW));
    expect(songsInView('new', entries, NOW)).toEqual(newSongs(entries, NOW));
    expect(songsInView('all', entries, NOW)).toEqual(allSongs(entries));
    expect(entries).toEqual(copy);
  });
  it('Singles: songs on no album, newest edit first; a deleted id on an album hurts nothing', () => {
    const albums = [{ trackIds: ['today', 'gone'] }, { trackIds: ['today', 'old'] }];
    expect(ids(singleSongs(entries, albums))).toEqual(['ahead', 'legacy', 'week', 'edge', 'past']);
    expect(ids(songsInView('singles', entries, NOW, albums))).toEqual(['ahead', 'legacy', 'week', 'edge', 'past']);
  });
  it('Singles: with no albums it is every song; with every song on an album it is empty', () => {
    expect(ids(songsInView('singles', entries, NOW))).toEqual(ids(allSongs(entries)));
    expect(songsInView('singles', entries, NOW, [{ trackIds: entries.map((x) => x.id) }])).toEqual([]);
  });
  it('All and Recent ignore albums', () => {
    const albums = [{ trackIds: ['today'] }];
    expect(songsInView('all', entries, NOW, albums)).toEqual(allSongs(entries));
    expect(songsInView('recent', entries, NOW, albums)).toEqual(recentSongs(entries, NOW));
  });
});
