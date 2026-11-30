import { expect, test, type Page } from '@playwright/test';

async function createSong(page: Page, title: string, lyrics: string) {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('song-title').fill(title);
  await page.getByTestId('section-text').first().fill(lyrics);
  await page.getByTestId('back').click();
  await expect(page.getByTestId('library')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('create a song, reload, reopen', async ({ page }) => {
  await expect(page.getByText('No songs yet')).toBeVisible();
  await createSong(page, 'Morning Light', 'First line\nSecond line');
  await expect(page.getByTestId('song-row')).toHaveCount(1);
  await expect(page.getByTestId('song-row')).toContainText('Morning Light');

  await page.reload();
  await expect(page.getByTestId('song-row')).toContainText('Morning Light');

  await page.getByTestId('song-row').click();
  await expect(page.getByTestId('song-title')).toHaveValue('Morning Light');
  await expect(page.getByTestId('section-text').first()).toHaveValue('First line\nSecond line');
});

test('delete, undo, and delete for good', async ({ page }) => {
  await createSong(page, 'Morning Light', 'First line\nSecond line');
  const row = page.getByTestId('song-row');

  await page.getByLabel('Delete Morning Light').click();
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('toast')).toContainText('Deleted “Morning Light”');

  await page.getByTestId('toast-undo').click();
  await expect(row).toHaveCount(1);
  await page.reload();
  await expect(row).toContainText('Morning Light');

  await page.getByLabel('Delete Morning Light').click();
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 10_000 });
  await page.reload();
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('a blank song is discarded on back', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('song-row')).toHaveCount(0);
});

test('typing then going straight back keeps the words', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('section-text').first().fill('Only a line, no title');
  await page.getByTestId('back').click();
  await expect(page.getByTestId('song-row')).toContainText('Untitled song');
  await page.reload();
  await page.getByTestId('song-row').click();
  await expect(page.getByTestId('section-text').first()).toHaveValue('Only a line, no title');
});
