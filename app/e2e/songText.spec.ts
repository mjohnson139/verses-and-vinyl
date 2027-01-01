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
  // The words have chords over them, so the chords of the bars do not show a second time. The sheet has them.
  const note = page.getByTestId('bar-chords').first();
  await expect(note).toHaveText('Keep the pulse');
  const sheet = async (start: string, bars: string) => {
    await page.getByTestId('section-bars').first().click();
    await expect(page.getByTestId('chart-start')).toHaveValue(start);
    await expect(page.getByTestId('chart-bars')).toHaveValue(bars);
    await page.getByTestId('chart-done').click();
  };
  const BARS = '| G | C(3) D(3) | x2';
  await sheet('1:03', BARS);

  // Each box is one Undo step: the note, the start time, the bars, the credit, the time signature, the capo.
  const undo = page.getByTestId('undo');
  await undo.click();
  await expect(note).toHaveCount(0);
  await sheet('1:03', BARS);
  await undo.click();
  await sheet('', BARS);
  await undo.click();
  await sheet('', '');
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
  await expect(note).toHaveText('Keep the pulse');
  await sheet('1:03', BARS);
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
  await expect(part.getByTestId('chord-pill')).toHaveText(['Em7', 'Em7', 'D/F#']);
  // The part with words shows only the chords over its words.
  await expect(page.getByTestId('section-card').first().getByTestId('chord-pill')).toHaveText(['G']);
  await expect(part.getByTestId('lyric-line')).toHaveCount(0);
  expect((await part.boundingBox())!.height).toBeLessThan(140);
  await part.getByTestId('add-words').click();
  await expect(part.getByTestId('lyric-line')).toBeFocused();
  await page.keyboard.type('La la');
  await expect(part.getByTestId('lyric-line')).toHaveValue('La la');
  await expect(part.getByTestId('chord-pill')).toHaveCount(3);
});

// The owner, 2027-01-01: bars drawn as boxes do not work; show the normal chords.
for (const mode of ['lyrics', 'chords'] as const) {
  test(`a part with only bars shows the normal chord tags in ${mode} mode, and a long row wraps`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await openImport(page);
    await page.getByTestId('import-text').fill('{title: Tags}\n{comment: Break | 1:20.4}\n{comment: | Cadd9(2) D/F#(2) | Em7(3) D(1) | F#m7b5 | Bbmaj7 | x2}\n{comment: | G | Cadd9 |}');
    await page.getByTestId('import-add').click();
    await page.getByTestId(`mode-${mode}`).click();
    const part = page.getByTestId('bar-chords');
    await expect(part.getByTestId('chord-pill')).toHaveText(['Cadd9', 'D/F#', 'Em7', 'D', 'F#m7b5', 'Bbmaj7', 'G', 'Cadd9']);
    await expect(part.getByTestId('bar-row').first()).toContainText('×2');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${mode}.png` });
    const box = (await part.boundingBox())!;
    for (const pill of await part.getByTestId('chord-pill').all()) {
      const b = (await pill.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
    }
    await part.click();
    await expect(page.getByTestId('chart-bars')).toBeVisible();
  });
}
