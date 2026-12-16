import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// The Sound tab (#134) and the song row in My Songs (#135), epic #133.

async function newSong(page: Page, title: string, lyrics: string) {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('song-title').fill(title);
  await page.getByTestId('lyric-line').first().fill(lyrics);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('R1: three tabs, and Sound shows the sound page instead of the song', async ({ page }) => {
  await newSong(page, 'Here and Now', 'First line');
  for (const [id, label] of [['mode-lyrics', 'Lyrics'], ['mode-chords', 'Chords'], ['mode-sound', 'Sound']]) {
    await expect(page.getByTestId(id!)).toHaveText(label!);
  }
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('mode-sound')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('mode-lyrics')).toHaveAttribute('aria-selected', 'false');
  await expect(page.getByTestId('sound-panel')).toBeVisible();
  await expect(page.getByTestId('section-card')).toHaveCount(0);
  await expect(page.getByTestId('section-bar')).toHaveCount(0);
  await page.getByTestId('mode-lyrics').click();
  await expect(page.getByTestId('sound-panel')).toHaveCount(0);
  await expect(page.getByTestId('lyric-line').first()).toHaveValue('First line');
});

test('R2: the sound is saved, comes back after a reload, and Undo takes it back', async ({ page }) => {
  await newSong(page, 'Here and Now', 'First line');
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('sound-input').fill('gentle chant, soft hand drum and a steady drone');
  await expect(page.getByTestId('sound-preview')).toContainText('gentle chant, soft hand drum and a steady drone');
  await page.getByTestId('back').click();
  await page.reload();
  await page.getByTestId('song-row').click();
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('sound-input')).toHaveValue('gentle chant, soft hand drum and a steady drone');

  await page.getByTestId('sound-input').fill('gentle chant, more');
  await page.getByLabel('Undo').click();
  await expect(page.getByTestId('sound-input')).toHaveValue('gentle chant, soft hand drum and a steady drone');
});

test('R3: tempo, key and Instrumental change the prompt at once', async ({ page }) => {
  await newSong(page, 'Here and Now', 'First line');
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('sound-input').fill('gentle chant');
  await page.getByTestId('sound-bpm').fill('72');
  await expect(page.getByTestId('sound-preview')).toContainText('72 bpm');
  await expect(page.getByTestId('bpm-tag')).toHaveText('72 bpm');

  await page.getByTestId('sound-key').click();
  await page.getByTestId('key-option-D major').click();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('sound-key')).toContainText('D major');
  await expect(page.getByTestId('sound-preview')).toContainText('key of D major');

  await page.getByTestId('sound-instrumental').click();
  await expect(page.getByTestId('sound-preview')).toHaveText('gentle chant, instrumental, no vocals, key of D major, 72 bpm');
  await page.getByLabel('Undo').click();
  await expect(page.getByTestId('sound-preview')).toHaveText('gentle chant, key of D major, 72 bpm');
});

test('R4: Copy prompt and Copy full brief copy the same text as Export', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await newSong(page, 'Here and Now', 'First line');
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('sound-input').fill('gentle chant');
  const clip = () => page.evaluate(() => navigator.clipboard.readText());

  await page.getByTestId('sound-copy-prompt').click();
  await expect(page.getByTestId('sound-copy-prompt')).toHaveText('Copied');
  const prompt = await clip();
  await page.getByTestId('sound-copy-brief').click();
  const brief = await clip();
  expect(brief).toContain('Sound: gentle chant');

  await page.getByTestId('export').click();
  await page.getByText('Sound', { exact: true }).last().click();
  await page.getByTestId('export-copy').click();
  expect(await clip()).toBe(prompt);
  await page.getByText('Brief', { exact: true }).last().click();
  await page.getByTestId('export-copy').click();
  expect(await clip()).toBe(brief);
});

test('R5: the row shows a bin, the first line, and parts, chords and time', async ({ page }) => {
  await newSong(page, 'Here and Now', 'Under the porch light\nSecond line');
  await page.getByTestId('back').click();
  const row = page.getByTestId('song-row');
  await expect(row.getByTestId('song-first-line')).toHaveText('Under the porch light');
  await expect(row.getByTestId('song-meta')).toHaveText('1 part · 0 chords · just now');
  await expect(page.getByLabel('Delete Here and Now')).toBeVisible();
  await expect(page.getByTestId('dot-grid')).toHaveCount(1);
});

test('My Songs has Undo and Redo for deletes, after the toast has gone', async ({ page }) => {
  await newSong(page, 'Here and Now', 'First line');
  await page.getByTestId('back').click();
  const row = page.getByTestId('song-row');
  await expect(page.getByTestId('undo-delete')).toBeDisabled();
  await page.getByLabel('Delete Here and Now').click();
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 10_000 });

  await page.getByTestId('undo-delete').click();
  await expect(row).toContainText('Here and Now');
  await page.getByTestId('redo-delete').click();
  await expect(row).toHaveCount(0);
  await page.getByTestId('undo-delete').click();
  await page.reload();
  await expect(row).toContainText('Here and Now');
});

test('#171: instruments feed the prompt, save, undo, and Copy for Flow Music adds the lyrics', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await newSong(page, 'Here and Now', 'Under the porch light');
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('instrument-input')).toHaveCount(0);
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').first().fill('fingerpicked nylon guitar');
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').nth(1).fill('brushed drums');
  await expect(page.getByTestId('sound-preview')).toContainText('fingerpicked nylon guitar, brushed drums');

  await page.getByTestId('back').click();
  await page.reload();
  await page.getByTestId('song-row').click();
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('instrument-input')).toHaveCount(2);
  await expect(page.getByTestId('instrument-input').nth(1)).toHaveValue('brushed drums');

  await page.getByTestId('instrument-remove').nth(1).click();
  await expect(page.getByTestId('instrument-input')).toHaveCount(1);
  await expect(page.getByTestId('sound-preview')).not.toContainText('brushed drums');
  await page.getByLabel('Undo').click();
  await expect(page.getByTestId('instrument-input')).toHaveCount(2);

  for (let i = 2; i < 8; i++) await page.getByTestId('instrument-add').click();
  await expect(page.getByTestId('instrument-input')).toHaveCount(8);
  await expect(page.getByTestId('instrument-add')).toHaveCount(0);

  await page.getByTestId('sound-copy-flow').click();
  await expect(page.getByTestId('sound-copy-flow')).toHaveText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Sound: .*fingerpicked nylon guitar, brushed drums/);
  expect(text).toContain('\n\nLyrics:\n[');
  expect(text).toContain('Under the porch light');
});
