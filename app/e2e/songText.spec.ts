import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Songs in and out as text (epic #261). The fixture fails any test that sends a request to another host (R8).

const SUNO = '[Intro]\n\n[Verse 1]\nPorch light burning low\nMoths around the door\n\n[Chorus]\nLeave it on for me';
const CHART = '{title: Porch Light}\n{key: G}\n{capo: 3}\n{time: 4/4}\n{tempo: 104}\n{start_of_verse: Verse 1}\n[G]Porch light [C]burning low\n{end_of_verse}\n';

async function openImport(page: Page) {
  await page.getByTestId('menu').click();
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('import-sheet')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('R5: a pasted Suno song shows what was found, opens with its parts, and is there after a reload', async ({ page }) => {
  await openImport(page);
  await expect(page.getByTestId('import-add')).toBeDisabled();
  await page.getByTestId('import-text').fill(SUNO);
  await page.getByTestId('import-title').fill('Porch Light');
  await page.getByTestId('import-sound').fill('warm folk, brushed drums, 104 BPM');
  await expect(page.getByTestId('import-found')).toContainText('3 parts');
  await expect(page.getByTestId('import-found')).toContainText('Intro → Verse 1 → Chorus');
  await page.getByTestId('import-add').click();
  await expect(page.getByTestId('song-title')).toHaveValue('Porch Light');
  await expect(page.getByTestId('section-card')).toHaveCount(3);
  await expect(page.getByTestId('bpm-tag')).toHaveText('104 bpm');
  await page.reload();
  await page.getByTestId('song-row').filter({ hasText: 'Porch Light' }).click();
  await expect(page.getByTestId('section-card')).toHaveCount(3);
});

test('R5: a ChordPro file comes in through Bring songs back in', async ({ page }) => {
  await page.getByTestId('menu').click();
  const choosing = page.waitForEvent('filechooser');
  await page.getByTestId('restore').click();
  await (await choosing).setFiles({ name: 'porch.cho', mimeType: 'text/plain', buffer: Buffer.from(CHART) });
  await page.getByTestId('song-row').filter({ hasText: 'Porch Light' }).click();
  await expect(page.getByTestId('capo-tag')).toHaveText('Capo 3');
});

test('R6: the Suno tab copies each box on its own', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openImport(page);
  await page.getByTestId('import-text').fill(SUNO);
  await page.getByTestId('import-title').fill('Porch Light');
  await page.getByTestId('import-sound').fill('warm folk, brushed drums');
  await page.getByTestId('import-add').click();
  await page.getByTestId('export').click();
  await page.getByTestId('export-format-suno').click();
  const copied = async (box: string) => {
    await page.getByTestId(`suno-copy-${box}`).click();
    await expect(page.getByTestId(`suno-copy-${box}`)).toHaveText('Copied');
    return page.evaluate(() => navigator.clipboard.readText());
  };
  expect(await copied('title')).toBe('Porch Light');
  expect(await copied('style')).toBe('warm folk, brushed drums');
  expect(await copied('lyrics')).toBe(SUNO);
});

test('R7: capo, time signature, bars, start time and note are set, saved and undone', async ({ page }) => {
  await openImport(page);
  await page.getByTestId('import-text').fill(CHART.replace('{capo: 3}\n', '').replace('{time: 4/4}\n', ''));
  await page.getByTestId('import-add').click();
  await page.getByTestId('bpm-tag').click();
  await page.getByTestId('capo-option-3').click();
  await expect(page.getByTestId('capo-note')).toContainText('sounds in');
  await page.getByTestId('meter-option-6/8').click();
  await page.getByTestId('info-writer').fill('A. Writer');
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('capo-tag')).toHaveText('Capo 3');

  await page.getByTestId('mode-chords').click();
  await page.getByTestId('section-bars').first().click();
  await page.getByTestId('chart-bars').fill('| G | oops! |');
  await expect(page.getByTestId('chart-hint')).toContainText('Not saved yet');
  await page.getByTestId('chart-bars').fill('| G | C(3) D(3) | x2');
  await page.getByTestId('chart-start').fill('1:03');
  await page.getByTestId('chart-note').fill('Keep the pulse');
  await page.getByTestId('chart-done').click();
  const map = page.getByTestId('bar-map').first();
  await expect(map).toContainText('1:03 · Keep the pulse');
  await expect(map.getByTestId('bar-box').nth(1)).toHaveText('C•••D•••');

  // Each box is one Undo step: the note, the start time, the bars, the credit, the time signature, the capo.
  const undo = page.getByTestId('undo');
  await undo.click();
  await expect(map).not.toContainText('Keep the pulse');
  await undo.click();
  await expect(map).not.toContainText('1:03');
  await undo.click();
  await expect(page.getByTestId('bar-map')).toHaveCount(0);
  const details = async (check: () => Promise<void>) => {
    await page.getByTestId('bpm-tag').click();
    await check();
    await page.getByTestId('details-done').click();
  };
  await details(() => expect(page.getByTestId('info-writer')).toHaveValue('A. Writer'));
  await undo.click();
  await details(() => expect(page.getByTestId('info-writer')).toHaveValue(''));
  await undo.click();
  await details(() => expect(page.getByTestId('meter-option-none')).toBeChecked());
  await undo.click();
  await expect(page.getByTestId('capo-tag')).toHaveCount(0);
  for (let i = 0; i < 6; i++) await page.getByTestId('redo').click();
  await expect(map).toContainText('1:03 · Keep the pulse');
  await page.reload();
  await page.getByTestId('song-row').first().click();
  await expect(page.getByTestId('capo-tag')).toHaveText('Capo 3');
});

// The owner's test, 2027-01-01: a long title lost its last word, and a part with only bars had a large empty space.
test('a long title shows all its words, and a part with only bars has no empty line', async ({ page }) => {
  await openImport(page);
  await page.getByTestId('import-text').fill('{title: Thunderstorms in a Drawer}\n{comment: Verse 1 | 0:23.4}\n{comment: | Em7 | D |}\n[G]Seven umbrellas by the door\n\n{comment: Instrumental break | 1:20.4}\n{comment: | Em7 | Em7(2) D/F#(2) |}');
  await page.getByTestId('import-add').click();
  const title = page.getByTestId('song-title');
  await expect(title).toHaveValue('Thunderstorms in a Drawer');
  await expect.poll(() => title.evaluate((e) => [e.clientHeight, e.scrollHeight <= e.clientHeight, e.scrollWidth <= e.clientWidth])).toEqual([76, true, true]);
  await title.press('End');
  await title.press('Enter');
  await expect(title).toHaveValue('Thunderstorms in a Drawer');
  await expect(page.getByTestId('lyric-line').first()).toBeFocused();

  const part = page.getByTestId('section-card').nth(1);
  await expect(part.getByTestId('bar-map')).toBeVisible();
  await expect(part.getByTestId('lyric-line')).toHaveCount(0);
  expect((await part.boundingBox())!.height).toBeLessThan(160);
  await part.getByTestId('add-words').click();
  await expect(part.getByTestId('lyric-line')).toBeFocused();
  await page.keyboard.type('La la');
  await expect(part.getByTestId('lyric-line')).toHaveValue('La la');
});

for (const [width, onLine] of [[390, 4], [375, 4], [320, 2]] as const) {
  test(`the bars of a part are boxes, ${onLine} on a line at ${width}, and no chord is cut`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openImport(page);
    await page.getByTestId('import-text').fill(
      '{title: Boxes}\n{comment: Break | 1:20.4}\n{comment: | Cadd9(2) D/F#(2) | Em7(3) D(1) | Em7(2) D/F#(2) | F#m7b5 | Bbmaj7 | x2}\n{comment: | G D/F# Em7 Cadd9 | G | G |}\n{comment: | G | G | Cadd9(2) D(2) | Cadd9 |}',
    );
    await page.getByTestId('import-add').click();
    const map = page.getByTestId('bar-map');
    await expect(map).toBeVisible();
    if (process.env.SHOT) await map.screenshot({ path: `${process.env.SHOT}-${width}.png` });
    const boxes = map.getByTestId('bar-row').last().getByTestId('bar-box');
    await expect(boxes).toHaveCount(4);
    await expect(map).toContainText('Play 2 times');
    const tops = await boxes.evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(4 / onLine);
    expect(await map.getByTestId('bar-box').evaluateAll((all) => all.every((box) => box.scrollWidth <= box.clientWidth && [...box.querySelectorAll('*')].every((e) => e.scrollWidth <= e.clientWidth)))).toBe(true);
  });
}
