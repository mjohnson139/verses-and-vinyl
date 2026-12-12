import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
];

for (const { name, width, height } of sizes) {
  test(`screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
    await page.getByTestId('details-open').click();
    await page.getByTestId('key-option-G major').click();
    await page.getByTestId('bpm-input').fill('96');
    await page.screenshot({ path: `e2e/screenshots/details-${name}.png` });
    await page.getByTestId('details-done').click();
    await expect(page.getByTestId('details-sheet')).toHaveCount(0);
    await page.screenshot({ path: `e2e/screenshots/editor-${name}.png`, fullPage: true });
    await page.getByTestId('export').click();
    await expect(page.getByTestId('export-sheet')).toBeVisible();
    await page.screenshot({ path: `e2e/screenshots/export-${name}.png` });
    await page.getByTestId('export-close').click();
    await expect(page.getByTestId('export-sheet')).toHaveCount(0);
    await page.getByTestId('back').click();
    await expect(page.getByTestId('song-row')).toContainText('Morning Light');
    await page.screenshot({ path: `e2e/screenshots/library-${name}.png`, fullPage: true });
  });
}

test('the details sheet scrolls to Done on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  await page.getByTestId('new-song').click();
  await page.getByTestId('details-open').click();
  const sheet = await page.getByTestId('details-sheet').boundingBox();
  expect(sheet?.y ?? -1).toBeGreaterThanOrEqual(0);
  await page.getByTestId('details-done').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('details-done')).toBeInViewport();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('details-sheet')).toHaveCount(0);
});

// Chords mode (#34): written to docs/screenshots/34/ for the PR.
const chordSizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 1024, height: 1366 },
];

const chordSong = () => {
  const line = (id: string, text: string, chords: [string, number][]) => ({
    id,
    text,
    chords: chords.map(([symbol, offset], i) => ({ id: `${id}c${i}`, symbol, offset })),
  });
  const song = {
    id: 'demo',
    title: 'Paper Planets',
    sections: {
      v: {
        id: 'v',
        kind: 'verse',
        name: 'Verse 1',
        lines: [
          line('v1', 'Paper planets on my ceiling', [['Am', 0], ['G', 6], ['C', 14]]),
          line('v2', 'Dreaming of a wider sky', [['F', 0], ['G', 12]]),
        ],
      },
      c: {
        id: 'c',
        kind: 'chorus',
        name: 'Chorus',
        lines: [line('c1', 'Hold me through the morning light', [['C', 0], ['F', 8], ['G', 20]])],
      },
    },
    arrangement: [
      { id: 'o1', sectionId: 'v' },
      { id: 'o2', sectionId: 'c' },
    ],
    key: 'C major',
    bpm: 96,
    updatedAt: 1,
    schemaVersion: 1,
  };
  return {
    '/vv/songs/demo.json': JSON.stringify(song),
    '/vv/index.json': JSON.stringify([{ id: 'demo', title: song.title, updatedAt: 1 }]),
  };
};

for (const { name, width, height } of chordSizes) {
  test(`chords screenshots at ${name} width`, async ({ page }) => {
    const dir = '../docs/screenshots/34';
    await page.setViewportSize({ width, height });
    await page.addInitScript((files) => {
      if (!localStorage.getItem('verses-and-vinyl:files')) {
        localStorage.setItem('verses-and-vinyl:files', JSON.stringify(files));
      }
    }, chordSong());
    await page.goto('/');
    await page.getByTestId('song-row').click();
    await expect(page.getByTestId('chord-pill')).toHaveCount(8);
    await page.screenshot({ path: `${dir}/lyrics-${name}.png` });

    await page.getByTestId('mode-chords').click();
    // Tap the "r" of "wider" on the second line.
    const line = page.getByTestId('chord-line').nth(1);
    const at = await line.evaluate((el, n) => {
      const text = el.firstChild as Text;
      const range = document.createRange();
      range.setStart(text, n);
      range.setEnd(text, n + 1);
      const r = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 };
    }, 17);
    await line.click({ position: at });
    await expect(page.getByTestId('chord-picker')).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/picker-${name}.png` });

    await page.getByTestId('picker-close').click();
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
    // And unfolds when it closes.
    await expect(page.getByTestId('mode-chords')).toBeInViewport({ ratio: 1 });
    await page.getByTestId('chord-pill').nth(1).click();
    await expect(page.getByTestId('chord-edit')).toBeVisible();
    await page.screenshot({ path: `${dir}/edit-${name}.png` });
  });
}

// Back up my songs (#27): written to docs/screenshots/27/ for the PR.
for (const { name, width, height } of chordSizes) {
  test(`backup screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const [title, line] of [['Morning Light', 'First line'], ['Harbour Song', 'Low tide'], ['Paper Moons', 'Fold it twice']]) {
      await page.getByTestId('new-song').click();
      await page.getByTestId('song-title').fill(title!);
      await page.getByTestId('lyric-line').first().fill(line!);
      // In two panes there is no back row: the list is already on screen.
      if (await page.getByTestId('back').count()) await page.getByTestId('back').click();
    }
    await page.screenshot({ path: `../docs/screenshots/27/library-${name}.png` });
    await page.getByTestId('menu').click();
    await expect(page.getByTestId('backup')).toBeVisible();
    await page.screenshot({ path: `../docs/screenshots/27/menu-${name}.png` });
  });
}

// Bring songs back in (#49): written to docs/screenshots/49/ for the PR.
for (const { name, width, height } of chordSizes) {
  test(`restore screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const [title, line] of [['Morning Light', 'First line'], ['Harbour Song', 'Low tide']]) {
      await page.getByTestId('new-song').click();
      await page.getByTestId('song-title').fill(title!);
      await page.getByTestId('lyric-line').first().fill(line!);
      // In two panes there is no back row: the list is already on screen.
      if (await page.getByTestId('back').count()) await page.getByTestId('back').click();
    }
    await page.getByTestId('menu').click();
    const downloading = page.waitForEvent('download');
    await page.getByTestId('backup').click();
    const zipPath = await (await downloading).path();
    await page.getByLabel('Delete Harbour Song').click();
    await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 10_000 });
    await page.getByTestId('menu').click();
    await expect(page.getByTestId('restore')).toBeVisible();
    await page.screenshot({ path: `../docs/screenshots/49/menu-${name}.png` });
    const choosing = page.waitForEvent('filechooser');
    await page.getByTestId('restore').click();
    await (await choosing).setFiles(zipPath);
    await expect(page.getByTestId('toast')).toHaveText('Added 1 song');
    await page.screenshot({ path: `../docs/screenshots/49/result-${name}.png` });
  });
}

// Undo and redo (#28): written to docs/screenshots/28/ for the PR.
for (const { name, width, height } of chordSizes) {
  test(`undo screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().click();
    await page.keyboard.type('First line');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second line');
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('redo')).toBeEnabled();
    await expect(page.getByTestId('undo')).toBeEnabled();
    await page.screenshot({ path: `../docs/screenshots/28/editor-${name}.png` });
  });
}

// Sections (#29): written to docs/screenshots/29/ for the PR.

/**
 * The bar scrolls a new section into view. Waits until the list has stopped,
 * so the shot is steady and Playwright's tap doesn't scroll a moving list
 * sideways (on the web the list can scroll sideways: ChordLine's hidden
 * measuring text is 4000 px wide).
 */
async function listSettled(page: Page) {
  const card = page.getByTestId('section-card').last();
  let last: number | null = null;
  await expect
    .poll(
      async () => {
        const top = (await card.boundingBox())?.y ?? null;
        const still = top === last;
        last = top;
        return still;
      },
      { intervals: [150] },
    )
    .toBe(true);
}

for (const { name, width, height } of chordSizes) {
  test(`sections screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().fill('Paper planets on my ceiling');
    await page.getByTestId('add-chorus').click();
    await page.keyboard.type('Hold me through the morning light');
    await page.getByTestId('add-chorus').click();
    await expect(page.getByTestId('linked')).toHaveCount(2);
    await listSettled(page);
    await page.screenshot({ path: `../docs/screenshots/29/bar-${name}.png` });
    await page.getByTestId('linked').last().click();
    await expect(page.getByTestId('linked-info')).toBeVisible();
    await page.screenshot({ path: `../docs/screenshots/29/linked-${name}.png` });
    await page.getByTestId('make-unique').click();
    await expect(page.getByTestId('linked')).toHaveCount(0);
    await page.screenshot({ path: `../docs/screenshots/29/unique-${name}.png` });
  });
}

// History and compare (#35).
for (const { name, width, height } of sizes) {
  test(`history screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
    await page.getByTestId('history').click();
    await page.getByTestId('version-name').fill('First draft');
    await page.getByTestId('version-save').click();
    await expect(page.getByTestId('version-row')).toHaveCount(1);
    await page.screenshot({ path: `e2e/screenshots/history-${name}.png` });
    await page.getByTestId('history-close').click();
    await page.getByTestId('lyric-line').nth(1).fill('Changed line');
    await page.getByTestId('history').click();
    await page.getByTestId('version-compare').click();
    await expect(page.getByTestId('compare')).toBeVisible();
    await page.screenshot({ path: `e2e/screenshots/compare-${name}.png` });
  });
}

// Smooth editor (#57): written to docs/screenshots/57/ for the PR.
/** chordSong with the chorus played twice (a linked copy). */
function smoothSong() {
  const files = chordSong();
  const song = JSON.parse(files['/vv/songs/demo.json']);
  song.arrangement.push({ id: 'o3', sectionId: 'c' });
  files['/vv/songs/demo.json'] = JSON.stringify(song);
  return files;
}

const smoothSizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
];

for (const { name, width, height } of smoothSizes) {
  test(`smooth editor screenshots at ${name} width`, async ({ page }) => {
    const dir = '../docs/screenshots/57';
    // The sheets' and the popover's springs settle in under a second.
    const settle = () => page.waitForTimeout(900);
    await page.setViewportSize({ width, height });
    await page.addInitScript((files) => {
      if (!localStorage.getItem('verses-and-vinyl:files')) {
        localStorage.setItem('verses-and-vinyl:files', JSON.stringify(files));
      }
    }, smoothSong());
    await page.goto('/');
    await page.getByTestId('song-row').click();
    await expect(page.getByTestId('chord-pill')).toHaveCount(11);
    await settle();
    await page.screenshot({ path: `${dir}/lyrics-${name}.png` });

    // The banner, on the second copy of the chorus.
    await page.getByTestId('linked').last().click();
    await expect(page.getByTestId('linked-info')).toBeVisible();
    await settle();
    await page.screenshot({ path: `${dir}/linked-${name}.png` });
    await page.getByTestId('linked').last().click();
    await expect(page.getByTestId('linked-info')).toHaveCount(0);

    await page.getByTestId('key-tag').click();
    await expect(page.getByTestId('details-sheet')).toBeVisible();
    await settle();
    await page.screenshot({ path: `${dir}/details-${name}.png` });
    await page.getByTestId('details-done').click();
    await expect(page.getByTestId('details-sheet')).toHaveCount(0);

    await page.getByTestId('mode-chords').click();
    // Tap the "r" of "wider" on the second line, in the first verse.
    const line = page.getByTestId('chord-line').nth(1);
    const at = await line.evaluate((el, n) => {
      const text = el.firstChild as Text;
      const range = document.createRange();
      range.setStart(text, n);
      range.setEnd(text, n + 1);
      const r = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 };
    }, 17);
    await line.click({ position: at });
    await expect(page.getByTestId('chord-picker')).toBeVisible();
    await settle();
    // #79: the picker is a popover at the letter.
    await page.screenshot({ path: `../docs/screenshots/79/picker-${name}.png` });
    await page.getByTestId('picker-build').click();
    await settle();
    await page.screenshot({ path: `../docs/screenshots/79/build-${name}.png` });

    await page.getByTestId('picker-close').click();
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
    await page.getByTestId('chord-pill').nth(1).click();
    await expect(page.getByTestId('chord-edit')).toBeVisible();
    await settle();
    await page.screenshot({ path: `${dir}/edit-${name}.png` });
  });
}

const layoutSizes = [
  { name: '390x844', width: 390, height: 844 },
  { name: '820x1180', width: 820, height: 1180 },
  { name: '1180x820', width: 1180, height: 820 },
];

for (const { name, width, height } of layoutSizes) {
  test(`layout screenshots at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
    await page.screenshot({ path: `e2e/screenshots/layout-${name}.png` });
  });
}

// Arrange, move and delete parts (#30): written to docs/screenshots/30/ for the PR.
const arrangeSizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 1024, height: 1366 },
];

for (const { name, width, height } of arrangeSizes) {
  test(`arrange screenshots at ${name} width`, async ({ page }) => {
    const dir = '../docs/screenshots/30';
    // The sheet and the toast spring in under a second.
    const settle = () => page.waitForTimeout(900);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().fill('Paper planets on my ceiling');
    await page.getByTestId('add-chorus').click();
    await page.keyboard.type('Hold me through the morning light');
    await page.getByTestId('add-verse').click();
    await page.keyboard.type('Rain on the window glass');
    await page.getByTestId('add-chorus').click();
    await expect(page.getByTestId('section-name')).toHaveText(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
    await listSettled(page);

    await page.getByTestId('section-more').nth(1).click();
    await expect(page.getByTestId('arrange-sheet')).toBeVisible();
    await expect(page.getByTestId('arrange-row')).toHaveCount(4);
    await settle();
    await page.screenshot({ path: `${dir}/arrange-${name}.png` });

    await page.getByRole('button', { name: 'Delete Chorus', exact: true }).last().click();
    await expect(page.getByTestId('toast')).toContainText('Removed one Chorus. The other copies stay.');
    await settle();
    await page.screenshot({ path: `${dir}/delete-toast-${name}.png` });
  });
}

// Albums (epic #136): My Songs with an album, the album screen and Add to album, for the PR.
for (const { name, width, height } of sizes) {
  test(`album screenshots at ${name} width`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const [title, line] of [
      ['Morning Light', 'First line'],
      ['Harbour Song', 'Salt on the water'],
    ] as const) {
      await page.getByTestId('new-song').click();
      await page.getByTestId('song-title').fill(title);
      await page.getByTestId('lyric-line').first().fill(line);
      if (title === 'Morning Light') {
        await page.getByTestId('add-to-album').click();
        await page.getByTestId('new-album').click();
        await page.getByTestId('new-album-name').fill('Road songs');
        await page.getByTestId('new-album-add').click();
        await expect(page.getByTestId('album-option')).toHaveAttribute('aria-checked', 'true');
        await page.screenshot({ path: `e2e/screenshots/add-to-album-${name}.png` });
        await page.getByTestId('add-to-album-done').click();
        await expect(page.getByTestId('add-to-album-sheet')).toHaveCount(0);
      }
      await page.getByTestId('back').click();
      await expect(page.getByTestId('library')).toBeVisible();
    }
    await expect(page.getByTestId('album-cover')).toHaveCount(1);
    await page.screenshot({ path: `e2e/screenshots/library-albums-${name}.png`, fullPage: true });
    await page.getByLabel('Open album Road songs').click();
    await expect(page.getByTestId('track-row')).toHaveCount(1);
    await page.screenshot({ path: `e2e/screenshots/album-${name}.png`, fullPage: true });
  });
}
