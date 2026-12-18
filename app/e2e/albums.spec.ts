import { songsInView, sortAlbums } from '@verses-and-vinyl/domain';
import type { SongView } from '@verses-and-vinyl/domain';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Albums (epic #136): a library of 500 songs and 30 albums, kept in the web build's file store.

const NOW = Date.parse('2026-06-01T12:00:00Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const pad = (n: number) => String(n).padStart(3, '0');
const title = (i: number) => `Song ${pad(i)}`;

/** Song i was edited i * 1.5 hours ago; every 7th song was made in the last 5 days, the rest long ago. */
function entry(i: number) {
  return {
    id: `s${pad(i)}`,
    title: title(i),
    updatedAt: NOW - i * 1.5 * HOUR,
    createdAt: i % 7 === 0 ? NOW - (i % 5) * DAY - HOUR : NOW - 100 * DAY - i * HOUR,
    firstLine: `Line ${i}`,
    parts: 1,
    chords: 0,
  };
}

function songFile(e: ReturnType<typeof entry>) {
  return {
    id: e.id,
    title: e.title,
    sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [{ id: `${e.id}l`, text: e.firstLine, chords: [] }] } },
    arrangement: [{ id: 'o1', sectionId: 'v' }],
    key: '',
    bpm: 0,
    updatedAt: e.updatedAt,
    schemaVersion: 1,
  };
}

const COLORS = ['pink', 'violet', 'gold', 'green'];
const ROAD = [5, 3, 9, 1].map((i) => `s${pad(i)}`);

/** 30 albums. "Road songs" holds four songs in a set order; the others hold three. */
function albumList(count: number) {
  return Array.from({ length: count }, (_, k) => ({
    id: `a${pad(k + 1)}`,
    name: k === 0 ? 'Road songs' : `Album ${pad(k + 1)}`,
    color: COLORS[k % 4] as 'pink',
    trackIds: k === 0 ? ROAD : [10 + k, 40 + k, 70 + k].map((i) => `s${pad(i)}`),
    updatedAt: NOW,
    schemaVersion: 1,
  }));
}

function albumFiles(count: number): Record<string, string> {
  return Object.fromEntries(albumList(count).map((album) => [`/vv/albums/${album.id}.json`, JSON.stringify(album)]));
}

function library(songCount: number, albumCount: number) {
  const entries = Array.from({ length: songCount }, (_, k) => entry(k + 1));
  const files: Record<string, string> = { ...albumFiles(albumCount), '/vv/index.json': JSON.stringify(entries) };
  for (const e of entries) files[`/vv/songs/${e.id}.json`] = JSON.stringify(songFile(e));
  return { entries, files };
}

async function open(page: Page, files: Record<string, string>, rows: number | null) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((seed) => {
    if (!localStorage.getItem('verses-and-vinyl:files')) localStorage.setItem('verses-and-vinyl:files', JSON.stringify(seed));
  }, files);
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
  if (rows !== null) await expect(page.getByTestId('song-row').first()).toBeVisible();
}

/** The song titles in the list, top to bottom: scrolls the whole list, since rows far off screen are not drawn. */
async function listedTitles(page: Page): Promise<string[]> {
  const list = page.getByTestId('library');
  // The list's own order. The header shrinks as the list scrolls, so screen positions are not used: the rows are read in page order.
  const order: string[] = [];
  await list.evaluate((el) => (el.scrollTop = 0));
  let stuck = 0;
  for (let guard = 0; guard < 600 && stuck < 4; guard++) {
    await page.waitForTimeout(100);
    const rows = await list.evaluate((el) => [...el.querySelectorAll('[data-testid="song-row"]')].map((row) => (row as HTMLElement).innerText.split('\n')[1] ?? ''));
    // Each pass shows a run of rows in order. A row not seen yet goes in after the row before it in this pass.
    // A row that is still being drawn has no text yet: skip it, a later pass reads it.
    let after = -1;
    for (const text of rows) {
      if (!text) continue;
      const at = order.indexOf(text);
      if (at >= 0) after = at;
      else order.splice(++after, 0, text);
    }
    // The list grows as it draws more rows, so a scroll that goes nowhere is tried a few times before it counts as the end.
    const moved = await list.evaluate((el) => {
      const before = el.scrollTop;
      el.scrollTop += 300;
      return el.scrollTop !== before;
    });
    stuck = moved ? 0 : stuck + 1;
    if (!moved) await page.waitForTimeout(150);
  }
  return order;
}

const trackTitles = (page: Page) => page.getByTestId('track-title').allInnerTexts();
const roadTitles = () => ROAD.map((id) => title(Number(id.slice(1))));

/** Scroll My Songs to `y` and wait two frames, so the app has seen the scroll event (a finger's scroll ends long before its next tap). */
async function scrollLibrary(page: Page, y: number) {
  const list = page.getByTestId('library');
  await list.evaluate((el, to) => (el.scrollTop = to), y);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(y);
}

test.describe('with 500 songs and 30 albums', () => {
  const { entries, files } = library(500, 30);
  const albums = albumList(30);

  test.beforeEach(async ({ page }) => open(page, files, 500));

  test('the chips show what songsInView gives, in the same order', async ({ page }) => {
    test.setTimeout(180_000);
    for (const [view, chip, label] of [
      ['singles', 'view-singles', 'Singles'],
      ['recent', 'view-recent', 'Recent'],
      ['new', 'view-new', 'New'],
      ['all', 'view-all', 'All songs'],
    ] as [SongView, string, string][]) {
      await page.getByTestId(chip).click();
      await expect(page.getByTestId(chip)).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText(label, { exact: true }).last()).toBeVisible();
      const expected = songsInView(view, entries, NOW, albums).map((e) => e.title);
      expect(expected.length).toBeGreaterThan(0);
      // Wait until the list shows this view's first song, so no row of the view before is read.
      await expect(page.getByTestId('song-row').first()).toContainText(expected[0]!);
      await expect(page.getByTestId('song-row').filter({ hasText: expected[0]! })).toHaveCount(1);
      expect(await listedTitles(page)).toEqual(expected);
    }
    // The views differ, so a chip that did nothing would fail above.
    expect(songsInView('recent', entries, NOW, albums).length).toBeLessThan(500);
    expect(songsInView('new', entries, NOW, albums).length).toBeLessThan(songsInView('recent', entries, NOW, albums).length);
    expect(songsInView('singles', entries, NOW, albums).length).toBeLessThan(500);
  });

  test('Singles is the first view, and a song on an album is not in it', async ({ page }) => {
    await expect(page.getByTestId('view-singles')).toHaveAttribute('aria-selected', 'true');
    // Song 005 is on Road songs, Song 002 is on no album.
    await expect(page.getByTestId('song-row').filter({ hasText: title(2) })).toHaveCount(1);
    await expect(page.getByTestId('song-row').filter({ hasText: title(5) })).toHaveCount(0);
    await page.getByTestId('view-all').click();
    await expect(page.getByTestId('song-row').filter({ hasText: title(5) })).toHaveCount(1);
  });

  test('the album row shows 30 covers with their track counts', async ({ page }) => {
    await expect(page.getByTestId('album-cover')).toHaveCount(30);
    await expect(page.getByLabel('Open album Road songs')).toContainText('4 tracks');
    await expect(page.getByLabel('Open album Album 002')).toContainText('3 tracks');
  });

  test('a tap on a cover opens the album with its tracks in order', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    await expect(page.getByTestId('album-title')).toHaveText('Road songs');
    await expect(page.getByTestId('album-count')).toHaveText('4 tracks');
    expect(await trackTitles(page)).toEqual(roadTitles());
    // A song opens as usual, and Back from it returns to the album.
    await page.getByTestId('track-open').nth(1).click();
    await expect(page.getByTestId('song-title')).toHaveValue(title(3));
    await page.getByTestId('back').click();
    await expect(page.getByTestId('album-title')).toHaveText('Road songs');
    await page.getByTestId('album-back').click();
    await expect(page.getByTestId('album-cover')).toHaveCount(30);
  });

  test('the header and See all both open the Albums screen', async ({ page }) => {
    await expect(page.getByTestId('albums-header')).toContainText('Albums · 30');
    await page.getByTestId('albums-header').click();
    await expect(page.getByTestId('albums-screen')).toBeVisible();
    await page.getByTestId('back').click();
    await expect(page.getByTestId('albums-screen')).toHaveCount(0);
    await page.getByTestId('albums-see-all').click();
    await expect(page.getByTestId('albums-screen')).toBeVisible();
  });

  test('the Albums screen lists every album in order, and a tap opens the right one', async ({ page }) => {
    await page.getByTestId('albums-see-all').click();
    await expect(page.getByTestId('albums-cell')).toHaveCount(30);
    const names = sortAlbums(albums).map((a) => a.name);
    const labels = await page.getByTestId('albums-cell').evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label')));
    expect(labels).toEqual(names.map((n) => `Open album ${n}`));
    await page.getByTestId('albums-cell').filter({ hasText: 'Album 007' }).click();
    await expect(page.getByTestId('album-title')).toHaveText('Album 007');
    // Back from the album returns to the Albums screen, and Back from there to My Songs.
    await page.getByTestId('album-back').click();
    await expect(page.getByTestId('albums-screen')).toBeVisible();
    await page.getByTestId('back').click();
    await expect(page.getByTestId('albums-screen')).toHaveCount(0);
    await expect(page.getByTestId('album-cover')).toHaveCount(30);
  });

  test('Back from the Albums screen keeps the place in My Songs', async ({ page }) => {
    const list = page.getByTestId('library');
    await list.evaluate((el) => (el.scrollTop = 120));
    // A small offset: the header stays in view, so the tap does not scroll the list itself.
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(120);
    const before = await list.evaluate((el) => el.scrollTop);
    // A click event, not Playwright's click: its scroll-into-view moves the list before the tap (a finger does not).
    await page.getByTestId('albums-see-all').dispatchEvent('click');
    await expect(page.getByTestId('albums-screen')).toBeVisible();
    await page.getByTestId('back').click();
    await expect(page.getByTestId('albums-screen')).toHaveCount(0);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(before);
  });

  test('Album, Back, Back from the Albums screen keeps the place in My Songs', async ({ page }) => {
    const list = page.getByTestId('library');
    await scrollLibrary(page, 120);
    await page.getByTestId('albums-see-all').dispatchEvent('click');
    await expect(page.getByTestId('albums-screen')).toBeVisible();
    await page.getByTestId('albums-cell').first().click();
    await expect(page.getByTestId('album-title')).toBeVisible();
    // On iOS the list under the album went back to the top (owner, 2026-12-13). Do that here, then see that Back undoes it.
    await list.evaluate((el) => (el.scrollTop = 0));
    await page.getByTestId('album-back').click();
    await expect(page.getByTestId('album-title')).toHaveCount(0);
    await page.getByTestId('back').click();
    await expect(page.getByTestId('albums-screen')).toHaveCount(0);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(120);
  });

  test('Back from an album opened from the covers keeps the place in My Songs', async ({ page }) => {
    const list = page.getByTestId('library');
    await scrollLibrary(page, 120);
    await page.getByTestId('album-cover').first().dispatchEvent('click');
    await expect(page.getByTestId('album-title')).toBeVisible();
    await list.evaluate((el) => (el.scrollTop = 0));
    await page.getByTestId('album-back').click();
    await expect(page.getByTestId('album-title')).toHaveCount(0);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(120);
  });

  /** Press the grip of one track, drag it `rows` rows down (up when negative) in small steps, and let go. */
  async function dragTrack(page: Page, from: number, rows: number, via: 'grip' | 'row' = 'grip') {
    const handle = page.getByTestId('track-handle').nth(from);
    const box = (await handle.boundingBox())!;
    const next = (await page.getByTestId('track-row').nth(from + (rows > 0 ? 1 : -1)).boundingBox())!;
    const pitch = Math.abs(next.y - (await page.getByTestId('track-row').nth(from).boundingBox())!.y);
    const x = via === 'grip' ? box.x + box.width / 2 : box.x - 120;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    if (via === 'row') await page.waitForTimeout(600);
    for (let i = 1; i <= 12; i++) await page.mouse.move(x, y + (rows * pitch * i) / 12);
    await page.mouse.up();
  }

  test('drag a track by its grip to reorder it, and the order is kept', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    const [a, b, c, d] = roadTitles();
    // The Up and Down buttons are gone; each row has a grip.
    await expect(page.getByTestId('track-up')).toHaveCount(0);
    await expect(page.getByTestId('track-handle')).toHaveCount(4);
    await expect(page.getByLabel(`Reorder ${a}`)).toBeVisible();
    await dragTrack(page, 0, 2);
    await expect.poll(() => trackTitles(page)).toEqual([b, c, a, d]);
    await expect(page.getByTestId('toast')).toContainText(`Moved “${a}”`);
    // Undo puts the move back.
    await page.getByTestId('toast-undo').click();
    await expect.poll(() => trackTitles(page)).toEqual([a, b, c, d]);
    // Up works too.
    await dragTrack(page, 3, -2);
    await expect.poll(() => trackTitles(page)).toEqual([a, d, b, c]);
    await page.reload();
    await page.getByLabel('Open album Road songs').click();
    expect(await trackTitles(page)).toEqual([a, d, b, c]);
  });

  test('a drag that ends where it began changes nothing', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    await dragTrack(page, 1, 0.2);
    expect(await trackTitles(page)).toEqual(roadTitles());
    await expect(page.getByTestId('toast')).toHaveCount(0);
  });

  test('a long-press on a row drags it too', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    const [a, b, c, d] = roadTitles();
    await dragTrack(page, 1, 1, 'row');
    await expect.poll(() => trackTitles(page)).toEqual([a, c, b, d]);
    // The song did not open.
    await expect(page.getByTestId('album-title')).toBeVisible();
  });

  test('with reduced motion the drop still works', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByLabel('Open album Road songs').click();
    const [a, b, c, d] = roadTitles();
    await dragTrack(page, 2, -1);
    await expect.poll(() => trackTitles(page)).toEqual([a, c, b, d]);
  });

  test('remove a track, then Undo brings it back', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    const [a, b, c, d] = roadTitles();
    await page.getByLabel(`Remove ${b} from album`).click();
    await expect(page.getByTestId('toast')).toContainText('Removed from Road songs');
    await expect.poll(() => trackTitles(page)).toEqual([a, c, d]);
    await page.getByTestId('toast-undo').click();
    await expect.poll(() => trackTitles(page)).toEqual([a, b, c, d]);
    // The song itself was never removed.
    await page.getByTestId('album-back').click();
    await expect(page.getByText('500 songs', { exact: false })).toBeVisible();
  });

  test('rename an album with Edit', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    await page.getByTestId('album-edit').click();
    await page.getByTestId('album-name-input').fill('Tour songs');
    await page.getByTestId('swatch-green').click();
    await expect(page.getByTestId('swatch-green')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('album-edit-done').click();
    await expect(page.getByTestId('album-title')).toHaveText('Tour songs');
    await page.reload();
    await expect(page.getByLabel('Open album Tour songs')).toBeVisible();
    await expect(page.getByLabel('Open album Road songs')).toHaveCount(0);
  });

  test('delete an album: the songs stay, and Undo brings it back', async ({ page }) => {
    await page.getByLabel('Open album Road songs').click();
    await page.getByTestId('album-edit').click();
    await page.getByTestId('album-delete').click();
    await expect(page.getByTestId('album-delete-ask')).toContainText('Delete this album? The songs stay in My Songs.');
    // Cancel keeps it.
    await page.getByTestId('album-delete-cancel').click();
    await expect(page.getByTestId('album-delete')).toBeVisible();
    await page.getByTestId('album-delete').click();
    await page.getByTestId('album-delete-confirm').click();
    await expect(page.getByTestId('album-cover')).toHaveCount(29);
    await expect(page.getByTestId('toast')).toContainText('Deleted Road songs');
    await expect(page.getByText('500 songs', { exact: false })).toBeVisible();
    await expect(page.getByTestId('song-row').first()).toContainText(title(1));
    await page.getByTestId('toast-undo').click();
    await expect(page.getByTestId('album-cover')).toHaveCount(30);
    await page.reload();
    await expect(page.getByTestId('album-cover')).toHaveCount(30);
    await page.getByLabel('Open album Road songs').click();
    expect(await trackTitles(page)).toEqual(roadTitles());
  });

  test('a deleted album stays deleted after a reload', async ({ page }) => {
    await page.getByLabel('Open album Album 002').click();
    await page.getByTestId('album-edit').click();
    await page.getByTestId('album-delete').click();
    await page.getByTestId('album-delete-confirm').click();
    await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 10_000 });
    await page.reload();
    await expect(page.getByTestId('album-cover')).toHaveCount(29);
    await expect(page.getByText('500 songs', { exact: false })).toBeVisible();
  });
});

test.describe('with a few songs and no albums', () => {
  const { files } = library(3, 0);

  test.beforeEach(async ({ page }) => open(page, files, 3));

  test('there is no album row until there is an album', async ({ page }) => {
    await expect(page.getByTestId('albums-row')).toHaveCount(0);
    await expect(page.getByTestId('view-all')).toBeVisible();
  });

  test('Singles: a song leaves it when it joins an album, and All still shows it', async ({ page }) => {
    await expect(page.getByTestId('song-row')).toHaveCount(3);
    await page.getByTestId('song-row').first().click();
    await page.getByTestId('add-to-album').click();
    await page.getByTestId('new-album').click();
    await page.getByTestId('new-album-name').fill('Gone from singles');
    await page.getByTestId('new-album-add').click();
    await page.getByTestId('add-to-album-done').click();
    await page.getByTestId('back').click();
    await expect(page.getByTestId('song-row')).toHaveCount(2);
    await expect(page.getByTestId('song-row').filter({ hasText: title(1) })).toHaveCount(0);
    await page.getByTestId('view-all').click();
    await expect(page.getByTestId('song-row')).toHaveCount(3);
    await expect(page.getByTestId('song-row').filter({ hasText: title(1) })).toHaveCount(1);
  });

  test('a song made now is in New when the songwriter goes back, with no restart (#221)', async ({ page }) => {
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Dropout');
    await page.getByTestId('lyric-line').first().fill('Left my home for Colorado');
    await page.getByTestId('back').click();
    await page.getByTestId('view-new').click();
    await expect(page.getByTestId('song-row').first()).toContainText('Dropout');
    await page.getByTestId('view-recent').click();
    await expect(page.getByTestId('song-row').first()).toContainText('Dropout');
  });

  test('in two panes, a song made now is in New while it is open, and an older song is not (#221)', async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.getByTestId('song-row').filter({ hasText: title(1) }).click();
    await page.getByTestId('song-title').fill('Older, edited now');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Dropout');
    await page.getByTestId('lyric-line').first().fill('Left my home for Colorado');
    await page.getByTestId('view-new').click();
    await expect(page.getByTestId('song-row').first()).toContainText('Dropout');
    await expect(page.getByTestId('song-row').filter({ hasText: 'Older, edited now' })).toHaveCount(0);
  });

  test('Recent and New say so when they are empty', async ({ page }) => {
    // Only the fixed-clock songs are in range, so push the clock forward 30 days.
    await page.clock.setFixedTime(NOW + 30 * DAY);
    await page.reload();
    await page.getByTestId('view-recent').click();
    await expect(page.getByTestId('view-empty')).toHaveText('No songs edited in the last 14 days.');
    await page.getByTestId('view-new').click();
    await expect(page.getByTestId('view-empty')).toHaveText('No new songs in the last 14 days.');
  });

  test('Add to album from a song, with the helper off: New album, then the cover and the track', async ({ page }) => {
    await page.getByTestId('song-row').first().click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await page.getByTestId('add-to-album').click();
    await expect(page.getByTestId('add-to-album-sheet')).toBeVisible();
    await page.getByTestId('new-album').click();
    await expect(page.getByTestId('new-album-add')).toBeDisabled();
    await page.getByTestId('new-album-name').fill('Fresh start');
    await page.getByTestId('new-album-add').click();
    await expect(page.getByTestId('album-option')).toHaveCount(1);
    await expect(page.getByTestId('album-option')).toHaveAttribute('aria-checked', 'true');
    // The tick toggles, and each change is saved at once.
    await page.getByTestId('album-option').click();
    await expect(page.getByTestId('album-option')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('album-option').click();
    await expect(page.getByTestId('album-option')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('add-to-album-done').click();
    await expect(page.getByTestId('add-to-album-sheet')).toHaveCount(0);
    await page.getByTestId('back').click();
    await expect(page.getByTestId('album-cover')).toHaveCount(1);
    await expect(page.getByLabel('Open album Fresh start')).toContainText('1 track');
    await page.getByLabel('Open album Fresh start').click();
    expect(await trackTitles(page)).toEqual([title(1)]);
  });

  test('a long-press on a song row opens Add to album', async ({ page }) => {
    const row = page.getByTestId('song-row').nth(1).getByRole('button', { name: /^Open/ });
    const box = (await row.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await expect(page.getByTestId('add-to-album-sheet')).toBeVisible();
    await expect(page.getByTestId('editor')).toHaveCount(0);
    // An empty album has the hint.
    await page.getByTestId('new-album').click();
    await page.getByTestId('new-album-name').fill('Long press');
    await page.getByTestId('new-album-add').click();
    await page.getByTestId('add-to-album-done').click();
    await page.getByLabel('Open album Long press').click();
    expect(await trackTitles(page)).toEqual([title(2)]);
  });

  test('an album with no songs says how to add some', async ({ page }) => {
    await page.getByTestId('song-row').first().click();
    await page.getByTestId('add-to-album').click();
    await page.getByTestId('new-album').click();
    await page.getByTestId('new-album-name').fill('Empty');
    await page.getByTestId('new-album-add').click();
    await page.getByTestId('album-option').click();
    await page.getByTestId('add-to-album-done').click();
    await page.getByTestId('back').click();
    await page.getByLabel('Open album Empty').click();
    await expect(page.getByTestId('album-empty')).toContainText('No songs yet. Long-press a song in My Songs, or use Add to album in a song.');
  });
});

test.describe('with every song on an album', () => {
  const { files } = library(3, 0);
  const all = { id: 'a001', name: 'Everything', color: 'pink', trackIds: ['s001', 's002', 's003'], updatedAt: NOW, schemaVersion: 1 };
  files['/vv/albums/a001.json'] = JSON.stringify(all);

  test('Singles says so, and All shows the songs', async ({ page }) => {
    await open(page, files, null);
    await expect(page.getByTestId('view-empty')).toHaveText('Every song is on an album. Tap All to see them all.');
    await page.getByTestId('view-all').click();
    await expect(page.getByTestId('song-row')).toHaveCount(3);
  });
});

test.describe('with 200 albums', () => {
  const { files } = library(10, 200);

  test('the Albums screen scrolls to the last album', async ({ page }) => {
    await open(page, files, null);
    await page.getByTestId('albums-see-all').click();
    const last = sortAlbums(albumList(200)).at(-1)!.name;
    const list = page.getByTestId('albums-list');
    const target = page.getByLabel(`Open album ${last}`);
    for (let i = 0; i < 200 && !(await target.count()); i++) {
      await list.evaluate((el) => (el.scrollTop += 1500));
      await page.waitForTimeout(50);
    }
    await expect(target).toBeVisible();
  });
});
