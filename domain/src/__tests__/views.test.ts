import { describe, expect, it } from 'vitest';
import { DAY_MS, allSongs, newSongs, recentSongs, songsInView } from '../views';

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
  it('New: made in the last 14 days, newest first; an old row with no createdAt uses its edit time', () => {
    expect(ids(newSongs(entries, NOW))).toEqual(['ahead', 'legacy', 'week', 'edge']);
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
});
