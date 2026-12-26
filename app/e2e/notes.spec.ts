import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Hear the key, and tap notes on the Sound tab (#256). The web build plays nothing: it logs each sound.

const played = (page: Page) => page.evaluate(() => (globalThis as { __VV_E2E_NOTES__?: string[] }).__VV_E2E_NOTES__?.filter((x) => x !== 'stop') ?? []);
const clear = (page: Page) => page.evaluate(() => void ((globalThis as { __VV_E2E_NOTES__?: string[] }).__VV_E2E_NOTES__ = []));
const keySwitch = (page: Page) => page.getByRole('switch', { name: 'Play the scale when I pick a key' });

async function openSound(page: Page) {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('song-title').fill('Porch light');
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('notes-card')).toBeVisible();
}
async function pickKey(page: Page, key: string) {
  await page.getByTestId('sound-key').click();
  await page.getByTestId(`key-option-${key}`).click();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('details-sheet')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('R3: a picked key plays its scale once; Not set plays nothing', async ({ page }) => {
  await openSound(page);
  await page.getByTestId('sound-key').click();
  await page.getByTestId('key-option-G major').click();
  await expect.poll(() => played(page)).toEqual(['scale G major']);
  await page.getByTestId('key-option-E minor').click();
  await page.getByTestId('key-option-none').click();
  await expect(page.getByTestId('sound-key')).toContainText('Not set');
  expect(await played(page)).toEqual(['scale G major', 'scale E minor']);
});

test('R3: with the switch off a key is silent, also after a reload', async ({ page }) => {
  await openSound(page);
  await page.getByTestId('sound-key').click();
  await expect(keySwitch(page)).toBeChecked();
  await keySwitch(page).click();
  await page.getByTestId('key-option-G major').click();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('sound-key')).toContainText('G major');
  expect(await played(page)).toEqual([]);

  await page.getByTestId('back').click();
  await page.reload();
  await page.getByTestId('song-row').click();
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('sound-key').click();
  await expect(keySwitch(page)).not.toBeChecked();
  await page.getByTestId('key-option-D major').click();
  await expect(page.getByTestId('sound-key')).toContainText('D major');
  expect(await played(page)).toEqual([]);
});

test('R4: a tap plays one note, a slide plays each note it crosses, and the octave moves', async ({ page }) => {
  await openSound(page);
  await expect(page.getByTestId('notes-hint')).toContainText('no key');
  await expect(page.getByTestId('notes-key')).toHaveText('C major');
  await pickKey(page, 'G major');
  await expect(page.getByTestId('note-6')).toHaveText('F#');
  await clear(page);

  await page.getByTestId('note-2').click();
  await expect.poll(() => played(page)).toEqual(['note 59']);
  await clear(page);

  const box = (await page.getByTestId('notes-pad').boundingBox())!;
  const x = (i: number) => box.x + (box.width * (i + 0.5)) / 8;
  const y = box.y + box.height - 20;
  await page.mouse.move(x(0), y);
  await page.mouse.down();
  await page.mouse.move(x(7), y, { steps: 40 });
  await page.mouse.move(x(5), y, { steps: 12 });
  await page.mouse.up();
  expect(await played(page)).toEqual([55, 57, 59, 60, 62, 64, 66, 67, 66, 64].map((n) => `note ${n}`));
  await clear(page);

  await page.getByTestId('notes-lower').click();
  await expect(page.getByTestId('notes-octave')).toHaveText('One octave lower');
  await expect(page.getByTestId('notes-lower')).toBeDisabled();
  await page.getByTestId('note-0').click();
  await page.getByTestId('notes-higher').click();
  await page.getByTestId('notes-higher').click();
  await page.getByTestId('note-0').click();
  expect(await played(page)).toEqual(['note 43', 'note 67']);
});

test('R5: sounds never change the song', async ({ page }) => {
  await openSound(page);
  await pickKey(page, 'A minor');
  await page.getByLabel('Undo').click();
  await expect(page.getByTestId('sound-key')).toContainText('Not set');
  // One Undo is left for the title. Notes must not add a step, which would clear Redo.
  await expect(page.getByLabel('Redo')).toBeEnabled();
  await page.getByTestId('notes-scale').click();
  await page.getByTestId('note-3').click();
  await page.getByTestId('notes-higher').click();
  expect(await played(page)).toEqual(['scale A minor', 'scale C major', 'note 65']);
  await page.getByLabel('Redo').click();
  await expect(page.getByTestId('sound-key')).toContainText('A minor');
});

for (const [width, height] of [[320, 568], [390, 844], [1180, 820]] as const) {
  test(`R6: the notes and the key sheet fit at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSound(page);
    await pickKey(page, 'C# major');
    const pad = (await page.getByTestId('notes-pad').boundingBox())!;
    expect(pad.x).toBeGreaterThanOrEqual(0);
    expect(pad.x + pad.width).toBeLessThanOrEqual(width);
    for (let i = 0; i < 8; i++) {
      const cut = await page.getByTestId(`note-${i}`).evaluate((el) => {
        const text = el.querySelector('[dir]')!;
        return text.getBoundingClientRect().height > 24 || text.scrollWidth > el.clientWidth;
      });
      expect(cut, `note ${i} is cut or wraps`).toBe(false);
    }
    await page.getByTestId('notes-card').scrollIntoViewIfNeeded();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/notes-${width}.png` });
    await page.getByTestId('sound-key').click();
    await expect(page.getByTestId('key-sound')).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(700); // the sheet's spring, for the picture only
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/key-sheet-${width}.png` });
  });
}
