import { expect, test, type Locator, type Page } from '@playwright/test';

async function expectLines(page: Page, lines: string[]) {
  const fields = page.getByTestId('lyric-line');
  await expect(fields).toHaveCount(lines.length);
  for (const [i, line] of lines.entries()) await expect(fields.nth(i)).toHaveValue(line);
}

const caret = (field: Locator) =>
  field.evaluate((el) => (el as HTMLTextAreaElement).selectionStart);

async function createSong(page: Page, title: string, lyrics: string) {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('song-title').fill(title);
  await page.getByTestId('lyric-line').first().fill(lyrics);
  await page.getByTestId('back').click();
  await expect(page.getByTestId('library')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('the library names the build', async ({ page }) => {
  await expect(page.getByTestId('build-label')).toHaveText(/^web · [0-9a-f]{7}$/);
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
  await expectLines(page, ['First line', 'Second line']);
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
  await page.getByTestId('lyric-line').first().fill('Only a line, no title');
  await page.getByTestId('back').click();
  await expect(page.getByTestId('song-row')).toContainText('Untitled song');
  await page.reload();
  await page.getByTestId('song-row').click();
  await expectLines(page, ['Only a line, no title']);
});

test('write lines with Enter, join with Backspace, paste lines', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  const lines = page.getByTestId('lyric-line');

  await page.getByTestId('song-title').fill('Lines');
  await page.getByTestId('song-title').press('Enter');
  await expect(lines.first()).toBeFocused();

  await page.keyboard.type('First line');
  await page.keyboard.press('Enter');
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(1)).toBeFocused();
  await page.keyboard.type('Second line');
  await expectLines(page, ['First line', 'Second line']);

  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  await expectLines(page, ['First lineSecond line']);
  await expect(lines.first()).toBeFocused();
  await expect.poll(() => caret(lines.first())).toBe(10);

  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('One\nTwo\nThree');
  const four = ['First lineSecond line', 'One', 'Two', 'Three'];
  await expectLines(page, four);
  await expect(lines.nth(3)).toBeFocused();
  await expect.poll(() => caret(lines.nth(3))).toBe(5);

  // Backspace at the start of a section's first line does nothing.
  await lines.first().click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  await expectLines(page, four);

  await page.getByTestId('back').click();
  await expect(page.getByTestId('library')).toBeVisible();
  await page.reload();
  await page.getByTestId('song-row').click();
  await expectLines(page, four);
});

test('tapping "My Songs" in the editor goes back too', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('lyric-line').first().fill('A line to keep');
  await page.getByTestId('back').getByText('My Songs').click();
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('song-row')).toHaveCount(1);
});

test('a long line wraps and its field grows', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  const field = page.getByTestId('lyric-line').first();
  // One line of text is one 60px line, not more.
  await field.fill('A short line');
  await expect.poll(async () => (await field.boundingBox())?.height ?? 0).toBeLessThan(70);
  await field.fill(
    'Walking down the quiet river road at dawn I carry every little word I never said, ' +
      'and the morning light keeps humming back the melody of everything we used to be, ' +
      'until the whole wide sky remembers how to sing along with me',
  );
  await expect
    .poll(async () => (await field.boundingBox())?.height ?? 0)
    .toBeGreaterThan(120);
});

test('key and tempo show under the title and survive a reload', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('song-title').fill('Morning Light');
  await page.getByTestId('lyric-line').first().fill('First line');

  await page.getByTestId('details-open').click();
  await expect(page.getByTestId('details-sheet')).toBeVisible();
  await page.getByTestId('key-option-G major').click();
  await page.getByTestId('bpm-input').fill('96');
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('key-tag')).toHaveText('Key of G major');
  await expect(page.getByTestId('bpm-tag')).toHaveText('96 bpm');

  await page.getByTestId('back').click();
  await expect(page.getByTestId('library')).toBeVisible();
  await page.reload();
  await page.getByTestId('song-row').click();
  await expect(page.getByTestId('key-tag')).toHaveText('Key of G major');
  await expect(page.getByTestId('bpm-tag')).toHaveText('96 bpm');

  await page.getByTestId('key-tag').click();
  // A half-typed tempo keeps the stored one.
  await page.getByTestId('bpm-input').fill('1');
  await expect(page.getByTestId('bpm-tag')).toHaveText('96 bpm');
  await page.getByTestId('key-option-none').click();
  await page.getByTestId('bpm-input').clear();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('key-tag')).toHaveCount(0);
  await expect(page.getByTestId('bpm-tag')).toHaveCount(0);
  await expect(page.getByTestId('details-open')).toBeVisible();
});
