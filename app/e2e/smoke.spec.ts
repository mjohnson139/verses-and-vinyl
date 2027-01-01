import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';

async function expectLines(page: Page, lines: string[]) {
  const fields = page.getByTestId('lyric-line');
  await expect(fields).toHaveCount(lines.length);
  for (const [i, line] of lines.entries()) await expect(fields.nth(i)).toHaveValue(line);
}

const caret = (field: Locator) =>
  field.evaluate((el) => (el as HTMLTextAreaElement).selectionStart);

/** No two of these elements' boxes overlap (layout checks, owner 2026-12-06). */
async function expectNoOverlap(items: Locator) {
  const boxes = [];
  for (const el of await items.all()) boxes.push((await el.boundingBox())!);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const apart = a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;
      expect(apart, `items ${i} and ${j} overlap: ${JSON.stringify(a)} ${JSON.stringify(b)}`).toBe(true);
    }
  }
}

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

test('Key & tempo closes from its backdrop and keeps a typed tempo', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('lyric-line').first().fill('First line');
  await page.getByTestId('details-open').click();
  await expect(page.getByTestId('details-sheet')).toBeVisible();
  await page.getByTestId('bpm-input').fill('120');
  // The sheet covers the middle of the backdrop, so tap its top strip.
  await page.getByTestId('details-backdrop').click({ position: { x: 100, y: 20 } });
  await expect(page.getByTestId('details-sheet')).toHaveCount(0);
  await expect(page.getByTestId('bpm-tag')).toHaveText('120 bpm');
});

test('Key & tempo closes from Done', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('details-open').click();
  await expect(page.getByTestId('details-sheet')).toBeVisible();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('details-sheet')).toHaveCount(0);
});

test.describe('undo and redo', () => {
  const undo = (page: Page) => page.getByTestId('undo');
  const redo = (page: Page) => page.getByTestId('redo');
  const title = (page: Page) => page.getByTestId('song-title');
  const firstLine = (page: Page) => page.getByTestId('lyric-line').first();

  test('Undo takes back a run of typing in one step, and Redo brings it back', async ({ page }) => {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await expect(undo(page)).toBeDisabled();
    await expect(redo(page)).toBeDisabled();

    await title(page).click();
    await page.keyboard.type('Morning');
    await firstLine(page).click();
    await page.keyboard.type('Hello there');
    await expectLines(page, ['Hello there']);

    await undo(page).click();
    await expectLines(page, ['']);
    await expect(title(page)).toHaveValue('Morning');
    await undo(page).click();
    await expect(title(page)).toHaveValue('');
    await expect(undo(page)).toBeDisabled();
    await expect(redo(page)).toBeEnabled();

    await redo(page).click();
    await expect(title(page)).toHaveValue('Morning');
    await redo(page).click();
    await expectLines(page, ['Hello there']);
    await expect(redo(page)).toBeDisabled();

    await undo(page).click();
    await firstLine(page).click();
    await page.keyboard.type('Hi');
    await expect(redo(page)).toBeDisabled();
  });

  test('Undo after Enter, a join and a paste brings the lines back, and is saved', async ({ page }) => {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await firstLine(page).click();
    await page.keyboard.type('First line');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second line');
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    await expectLines(page, ['First lineSecond line']);
    await undo(page).click();
    await expectLines(page, ['First line', 'Second line']);

    await page.getByTestId('lyric-line').nth(1).click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('One\nTwo\nThree');
    const five = ['First line', 'Second line', 'One', 'Two', 'Three'];
    await expectLines(page, five);
    await undo(page).click();
    await expectLines(page, ['First line', 'Second line', '']);
    await undo(page).click();
    await expectLines(page, ['First line', 'Second line']);
    await redo(page).click();
    await redo(page).click();
    await expectLines(page, five);
    await undo(page).click();
    await undo(page).click();
    await expectLines(page, ['First line', 'Second line']);

    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
    await page.reload();
    await page.getByTestId('song-row').click();
    await expectLines(page, ['First line', 'Second line']);
  });

  test('Undo takes back a tempo, then a key', async ({ page }) => {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await firstLine(page).fill('First line');
    await page.getByTestId('details-open').click();
    await page.getByTestId('key-option-G major').click();
    await page.getByTestId('bpm-input').click();
    await page.keyboard.type('40');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('5');
    await page.getByTestId('details-done').click();
    await expect(page.getByTestId('key-tag')).toHaveText('Key of G major');
    await expect(page.getByTestId('bpm-tag')).toHaveText('45 bpm');

    await undo(page).click();
    await expect(page.getByTestId('bpm-tag')).toHaveCount(0);
    await expect(page.getByTestId('key-tag')).toHaveText('Key of G major');
    await undo(page).click();
    await expect(page.getByTestId('key-tag')).toHaveCount(0);
    await expect(page.getByTestId('details-open')).toBeVisible();
    await expectLines(page, ['First line']);

    await redo(page).click();
    await redo(page).click();
    await expect(page.getByTestId('key-tag')).toHaveText('Key of G major');
    await expect(page.getByTestId('bpm-tag')).toHaveText('45 bpm');
  });
});

test.describe('sections', () => {
  const names = (page: Page) => page.getByTestId('section-name');
  const linked = (page: Page) => page.getByTestId('linked');
  const line = (page: Page, n: number) => page.getByTestId('lyric-line').nth(n);
  const toast = (page: Page) => page.getByTestId('toast');
  const add = (page: Page, kind: 'verse' | 'chorus' | 'bridge') =>
    page.getByTestId(`add-${kind}`).click();
  const expectNames = (page: Page, expected: string[]) =>
    expect(names(page)).toHaveText(expected);

  async function newSong(page: Page) {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
  }

  test("the bar adds verses, a chorus and a bridge with the prototype's names", async ({ page }) => {
    await newSong(page);
    await expectNames(page, ['Verse 1']);

    await add(page, 'verse');
    await expectNames(page, ['Verse 1', 'Verse 2']);
    await expect(line(page, 1)).toBeFocused();
    await page.keyboard.type('Second verse');
    await expect(line(page, 1)).toHaveValue('Second verse');

    await add(page, 'chorus');
    await expectNames(page, ['Verse 1', 'Verse 2', 'Chorus']);
    await expect(linked(page)).toHaveCount(0);

    await add(page, 'bridge');
    await add(page, 'bridge');
    await expectNames(page, ['Verse 1', 'Verse 2', 'Chorus', 'Bridge', 'Bridge 2']);
  });

  test('Repeat chorus links the copies, and Make unique splits them', async ({ page }) => {
    await newSong(page);
    await line(page, 0).fill('Verse line');
    await add(page, 'chorus');
    await line(page, 1).click();
    await page.keyboard.type('Hold on');

    await add(page, 'chorus');
    await expect(toast(page)).toHaveText('Chorus repeated. It stays linked.');
    await expectNames(page, ['Verse 1', 'Chorus', 'Chorus']);
    await expect(linked(page)).toHaveCount(2);
    await expect(linked(page).first()).toHaveText('Linked ×2');
    await expect(linked(page).last()).toHaveText('Linked ×2');
    await expect(line(page, 2)).toHaveValue('Hold on');

    await line(page, 2).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' tight');
    await expect(line(page, 1)).toHaveValue('Hold on tight');
    await expect(line(page, 2)).toHaveValue('Hold on tight');

    await linked(page).nth(1).click();
    await expect(page.getByTestId('linked-info')).toBeVisible();
    await expect(page.getByTestId('linked-info')).toContainText('Edits here change all 2 copies of this chorus.');
    await page.getByTestId('make-unique').click();
    await expect(toast(page)).toHaveText('Unique now. Edits here stay here.');
    await expect(page.getByTestId('linked-info')).toHaveCount(0);
    await expect(linked(page)).toHaveCount(0);
    await expectNames(page, ['Verse 1', 'Chorus', 'Last Chorus']);

    await line(page, 2).click();
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await expect(line(page, 2)).toHaveValue('Hold on tight!');
    await expect(line(page, 1)).toHaveValue('Hold on tight');

    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
    await page.reload();
    await page.getByTestId('song-row').click();
    await expectNames(page, ['Verse 1', 'Chorus', 'Last Chorus']);
    await expectLines(page, ['Verse line', 'Hold on tight', 'Hold on tight!']);
  });

  test('Undo takes back Make unique, a repeat and an added section', async ({ page }) => {
    await newSong(page);
    await add(page, 'chorus');
    await add(page, 'chorus');
    await linked(page).last().click();
    await page.getByTestId('make-unique').click();

    const undo = page.getByTestId('undo');
    await undo.click();
    await expectNames(page, ['Verse 1', 'Chorus', 'Chorus']);
    await expect(linked(page)).toHaveText(['Linked ×2', 'Linked ×2']);
    await undo.click();
    await expectNames(page, ['Verse 1', 'Chorus']);
    await undo.click();
    await expectNames(page, ['Verse 1']);

    const redo = page.getByTestId('redo');
    await redo.click();
    await redo.click();
    await redo.click();
    await expectNames(page, ['Verse 1', 'Chorus', 'Last Chorus']);
  });

  test('the banner names the count', async ({ page }) => {
    await newSong(page);
    for (let i = 0; i < 3; i++) await add(page, 'chorus');
    await expect(linked(page)).toHaveText(['Linked ×3', 'Linked ×3', 'Linked ×3']);
    await linked(page).first().click();
    await expect(page.getByTestId('linked-info')).toContainText('Edits here change all 3 copies of this chorus.');
    await page.getByTestId('make-unique').click();
    await expectNames(page, ['Verse 1', 'Chorus (variation)', 'Chorus', 'Chorus']);
    await expect(linked(page)).toHaveText(['Linked ×2', 'Linked ×2']);
  });

  test('the Linked banner opens and closes from the same tap', async ({ page }) => {
    await newSong(page);
    await add(page, 'chorus');
    await add(page, 'chorus');
    await linked(page).first().click();
    await expect(page.getByTestId('linked-info')).toHaveCount(1);
    await linked(page).first().click();
    await expect(page.getByTestId('linked-info')).toHaveCount(0);
  });

  test('the mode switch reports the selected tab', async ({ page }) => {
    await newSong(page);
    await expect(page.getByTestId('mode-lyrics')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('mode-chords')).toHaveAttribute('aria-selected', 'false');
    await page.getByTestId('mode-chords').click();
    await expect(page.getByTestId('mode-chords')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('mode-lyrics')).toHaveAttribute('aria-selected', 'false');
    await page.getByTestId('mode-lyrics').click();
    await expect(page.getByTestId('mode-lyrics')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('mode-chords')).toHaveAttribute('aria-selected', 'false');
  });

  test('there is no Hide keyboard key without a keyboard', async ({ page }) => {
    await newSong(page);
    await line(page, 0).click();
    // The web export has no on-screen keyboard, so the key never shows here. That it
    // appears with the keyboard, and hides it, is only checked on devices.
    await expect(page.getByTestId('hide-keyboard')).toHaveCount(0);
  });

  test('Chords mode shows the hint instead of the bar', async ({ page }) => {
    await newSong(page);
    await expect(page.getByTestId('section-bar')).toBeVisible();
    await page.getByTestId('mode-chords').click();
    await expect(page.getByTestId('section-bar')).toHaveCount(0);
    await expect(page.getByTestId('chord-hint')).toBeVisible();
    await page.getByTestId('mode-lyrics').click();
    await expect(page.getByTestId('section-bar')).toBeVisible();
  });
});

test.describe('arrange', () => {
  const rows = (page: Page) => page.getByTestId('arrange-row');
  const rowNames = (page: Page) => page.getByTestId('arrange-name');
  const names = (page: Page) => page.getByTestId('section-name');
  const toast = (page: Page) => page.getByTestId('toast');
  const add = (page: Page, kind: 'verse' | 'chorus' | 'bridge') =>
    page.getByTestId(`add-${kind}`).click();
  const openArrange = (page: Page, n: number) =>
    page.getByTestId('section-more').nth(n).click();

  async function newSong(page: Page) {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
  }

  /** Verse 1, Chorus, Verse 2, each with words. */
  async function threePartSong(page: Page) {
    await newSong(page);
    await page.getByTestId('lyric-line').first().fill('Paper planets');
    await add(page, 'chorus');
    await page.keyboard.type('Hold me tight');
    await add(page, 'verse');
    await page.keyboard.type('Second morning');
  }

  test('R2: open Arrange from ⋯ with that part highlighted, move a part, Done', async ({ page }) => {
    await threePartSong(page);
    await openArrange(page, 1);

    const sheet = page.getByTestId('arrange-sheet');
    await expect(sheet).toBeVisible();
    await expect(page.getByText('Arrange song', { exact: true })).toBeVisible();
    await expect(page.getByText('Move parts up or down, or delete them. Undo brings anything back.')).toBeVisible();
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByTestId('arrange-num')).toHaveText(['1', '2', '3']);
    await expect(rowNames(page)).toHaveText(['Verse 1', 'Chorus', 'Verse 2']);
    await expect(page.getByTestId('arrange-line')).toHaveText(['Paper planets', 'Hold me tight', 'Second morning']);
    await expect(rows(page).nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(rows(page).nth(0)).not.toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('arrange-up').first()).toBeDisabled();
    await expect(page.getByTestId('arrange-down').last()).toBeDisabled();
    await expect(page.getByTestId('arrange-down').first()).toBeEnabled();

    await page.getByRole('button', { name: 'Move Chorus down', exact: true }).click();
    await expect(rowNames(page)).toHaveText(['Verse 1', 'Verse 2', 'Chorus']);
    await expect(rows(page).nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('arrange-num')).toHaveText(['1', '2', '3']);
    await expect(page.getByTestId('arrange-down').last()).toBeDisabled();

    await page.getByTestId('arrange-done').click();
    await expect(sheet).toHaveCount(0);
    await expect(names(page)).toHaveText(['Verse 1', 'Verse 2', 'Chorus']);

    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
    await page.reload();
    await page.getByTestId('song-row').click();
    await expect(names(page)).toHaveText(['Verse 1', 'Verse 2', 'Chorus']);
  });

  test('R2: delete one linked copy; the others keep their words', async ({ page }) => {
    await newSong(page);
    await page.getByTestId('lyric-line').first().fill('Verse line');
    await add(page, 'chorus');
    await page.keyboard.type('Hold on');
    await add(page, 'chorus');
    await expect(names(page)).toHaveText(['Verse 1', 'Chorus', 'Chorus']);

    await openArrange(page, 2);
    await expect(page.getByTestId('arrange-linked')).toHaveCount(2);
    await expect(page.getByTestId('arrange-linked')).toHaveText(['linked', 'linked']);
    await page.getByRole('button', { name: 'Delete Chorus', exact: true }).last().click();

    await expect(toast(page)).toContainText('Removed one Chorus. The other copies stay.');
    await expect(rowNames(page)).toHaveText(['Verse 1', 'Chorus']);
    await expect(page.getByTestId('arrange-linked')).toHaveCount(0);

    await page.getByTestId('arrange-done').click();
    await expect(page.getByTestId('arrange-sheet')).toHaveCount(0);
    await expect(names(page)).toHaveText(['Verse 1', 'Chorus']);
    await expectLines(page, ['Verse line', 'Hold on']);
  });

  test('R2: delete the last copy of a section, then Undo from the toast and from the header', async ({ page }) => {
    await threePartSong(page);
    await openArrange(page, 2);
    await page.getByRole('button', { name: 'Delete Verse 2', exact: true }).click();

    await expect(toast(page)).toContainText('Deleted Verse 2');
    await expect(rowNames(page)).toHaveText(['Verse 1', 'Chorus']);
    // The new last part is highlighted.
    await expect(rows(page).nth(1)).toHaveAttribute('aria-selected', 'true');

    await page.getByTestId('toast-undo').click();
    await expect(toast(page)).toHaveCount(0);
    await expect(rowNames(page)).toHaveText(['Verse 1', 'Chorus', 'Verse 2']);
    await expect(page.getByTestId('arrange-line')).toHaveText(['Paper planets', 'Hold me tight', 'Second morning']);

    await page.getByRole('button', { name: 'Delete Verse 2', exact: true }).click();
    await expect(rowNames(page)).toHaveText(['Verse 1', 'Chorus']);
    await page.getByTestId('arrange-done').click();
    await expect(page.getByTestId('arrange-sheet')).toHaveCount(0);
    await expect(names(page)).toHaveText(['Verse 1', 'Chorus']);

    await page.getByTestId('undo').click();
    await expect(names(page)).toHaveText(['Verse 1', 'Chorus', 'Verse 2']);
    await expectLines(page, ['Paper planets', 'Hold me tight', 'Second morning']);

    await page.getByTestId('redo').click();
    await expect(names(page)).toHaveText(['Verse 1', 'Chorus']);
  });

  test("R2: delete every part shows the empty hint, and the song's empty state", async ({ page }) => {
    await threePartSong(page);
    await openArrange(page, 0);
    for (let i = 0; i < 3; i++) await page.getByTestId('arrange-delete').first().click();

    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByTestId('arrange-empty')).toHaveText('No sections left. Add one from the bar below the song.');

    await page.getByTestId('arrange-done').click();
    await expect(page.getByTestId('arrange-sheet')).toHaveCount(0);
    await expect(page.getByTestId('no-sections')).toBeVisible();
  });

  test('R2: the backdrop closes Arrange, and the bar is hidden while it is open', async ({ page }) => {
    await threePartSong(page);
    const addVerse = page.getByTestId('add-verse');
    await expect(addVerse).toBeVisible();

    await openArrange(page, 0);
    await expect(page.getByTestId('arrange-sheet')).toBeVisible();
    // Invisible and out of reach: the scrim, not the bar, takes a tap here.
    const barWrap = page.getByTestId('section-bar').locator('..');
    await expect(barWrap).toHaveCSS('opacity', '0');
    await expect(addVerse.click({ trial: true, timeout: 1000 })).rejects.toThrow();

    await page.getByTestId('arrange-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(page.getByTestId('arrange-sheet')).toHaveCount(0);
    await expect(barWrap).toHaveCSS('opacity', '1');

    await add(page, 'verse');
    await expect(names(page)).toHaveText(['Verse 1', 'Chorus', 'Verse 2', 'Verse 3']);
  });
});

test.describe('chords', () => {
  const LINE = 'Paper planets on my ceiling';
  const pills = (page: Page) => page.getByTestId('chord-pill');
  const chip = (page: Page, symbol: string) =>
    page.getByTestId('chord-chip').filter({ hasText: new RegExp(`^${symbol}$`) });
  const pillX = async (pill: Locator) => (await pill.boundingBox())!.x;

  async function newSong(page: Page, lyrics = LINE) {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await page.getByTestId('lyric-line').first().fill(lyrics);
  }

  /** Taps the letter at `offset` in the first chord line, where the browser drew it. */
  async function tapLetter(page: Page, offset: number) {
    const line = page.getByTestId('chord-line').first();
    const at = await line.evaluate((el, n) => {
      const text = el.firstChild as Text;
      const range = document.createRange();
      range.setStart(text, n);
      range.setEnd(text, n + 1);
      const r = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 };
    }, offset);
    await line.click({ position: at });
  }

  async function placeAt(page: Page, offset: number, symbol: string) {
    await tapLetter(page, offset);
    await chip(page, symbol).first().click();
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
  }

  async function chordsMode(page: Page) {
    await page.getByTestId('mode-chords').click();
    await expect(page.getByTestId('chord-line').first()).toBeVisible();
  }

  test('place a chord on a letter', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await expect(page.getByTestId('chord-hint')).toBeVisible();
    await tapLetter(page, 0);
    await expect(page.getByTestId('chord-picker')).toContainText('Common chords');
    // The picker is a popover at the letter: the header stays as it is (#79).
    await expect(page.getByTestId('song-title')).toBeVisible();
    await chip(page, 'G').first().click();
    await expect(pills(page)).toHaveCount(1);
    await expect(pills(page)).toHaveText('G');
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
    await expect(page.getByTestId('song-title')).toBeVisible();
  });

  test('the picker offers the key\'s chords', async ({ page }) => {
    await newSong(page);
    await page.getByTestId('details-open').click();
    await page.getByTestId('key-option-A minor').click();
    await page.getByTestId('details-done').click();
    await chordsMode(page);
    await tapLetter(page, 0);
    const picker = page.getByTestId('chord-picker');
    await expect(picker).toContainText('Key of A minor');
    for (const symbol of ['Am', 'Bdim', 'C']) await expect(chip(page, symbol).first()).toBeVisible();
  });

  test('build your own chord', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await tapLetter(page, 0);
    // Both pages are always in the popover (#79): Build your own waits a page to the right, clipped, until it slides in.
    // Wait for the picker first: a count of 0 straight after the tap passed only because the popover hadn't mounted.
    const picker = page.getByTestId('chord-picker');
    await expect(picker).toBeVisible();
    // Where the first root is, from the popover's middle: right of it while hidden, left of it once shown.
    const firstRootX = async () => {
      const box = await picker.boundingBox();
      const root = await page.getByTestId('picker-root').first().boundingBox();
      return box && root ? root.x - (box.x + box.width / 2) : Number.NaN;
    };
    expect(await firstRootX()).toBeGreaterThan(0);
    await page.getByTestId('picker-build').click();
    await expect.poll(firstRootX).toBeLessThan(0);
    await page.getByTestId('picker-root').filter({ hasText: /^D$/ }).click();
    await page.getByTestId('picker-quality').filter({ hasText: /^sus4$/ }).click();
    await expect(page.getByTestId('picker-place')).toHaveText('Place Dsus4');
    await page.getByTestId('picker-place').click();
    await expect(pills(page)).toHaveText('Dsus4');
  });

  test('a tap on empty space closes the picker and places nothing', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await tapLetter(page, 0);
    const picker = page.getByTestId('chord-picker');
    await expect(picker).toBeVisible();
    // Beside the section's name, clear of the popover under the line.
    const tag = (await page.getByTestId('section-name').first().boundingBox())!;
    await page.mouse.click(tag.x + tag.width + 120, tag.y + tag.height / 2);
    await expect(picker).toHaveCount(0);
    await expect(pills(page)).toHaveCount(0);
  });

  test('the close button closes the picker', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await tapLetter(page, 0);
    await page.getByTestId('picker-close').click();
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
    await expect(pills(page)).toHaveCount(0);
  });

  /** The middle of letter `offset` in the first chord line, on the page. */
  async function letterCenter(page: Page, offset: number) {
    return page.getByTestId('chord-line').first().evaluate((el, n) => {
      const range = document.createRange();
      range.setStart(el.firstChild as Text, n);
      range.setEnd(el.firstChild as Text, n + 1);
      const r = range.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom };
    }, offset);
  }

  /** The tip of the popover's arrow: the x of its middle. */
  const arrowX = async (page: Page) => {
    const box = (await page.getByTestId('chord-picker').locator('xpath=preceding-sibling::*[1]').boundingBox())!;
    return box.x + box.width / 2;
  };

  for (const viewport of [{ width: 390, height: 844 }, { width: 1024, height: 1366 }]) {
    test(`the popover opens at the tapped letter, its arrow on it (${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await newSong(page);
      await chordsMode(page);
      const before = (await page.getByTestId('chord-line').first().boundingBox())!.y;
      const letter = await letterCenter(page, 6);
      await tapLetter(page, 6);
      const picker = page.getByTestId('chord-picker');
      await expect(picker).toBeVisible();
      // Let the spring settle.
      await page.waitForTimeout(1000);
      const box = (await picker.boundingBox())!;
      // Below the letter, close to it, compact and on screen.
      expect(box.y).toBeGreaterThan(letter.bottom);
      expect(box.y - letter.bottom).toBeLessThanOrEqual(30);
      expect(box.height).toBeLessThanOrEqual(380);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      if (viewport.width > 600) expect(box.width).toBeLessThanOrEqual(381);
      expect(Math.abs((await arrowX(page)) - letter.x)).toBeLessThanOrEqual(4);
      // The song didn't move.
      expect(Math.abs((await page.getByTestId('chord-line').first().boundingBox())!.y - before)).toBeLessThanOrEqual(1);
    });
  }

  test('a tap on another letter moves the popover there', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await tapLetter(page, 0);
    await expect(page.getByTestId('chord-picker')).toContainText('Paper');
    const far = await letterCenter(page, 20);
    await tapLetter(page, 20);
    await expect(page.getByTestId('chord-picker')).toContainText('ceiling');
    await expect.poll(async () => Math.abs((await arrowX(page)) - far.x)).toBeLessThanOrEqual(4);
    await chip(page, 'G').first().click();
    await expect(pills(page)).toHaveCount(1);
  });

  test('the popover is whole when it moves from below one line to above a lower line', async ({ page }) => {
    // Owner, 2026-12-05, iPhone: after a popover under an upper line, a tap on the last line showed only the
    // popover's title strip. The old `top` stayed set when it moved above, so it was squeezed between two edges.
    await newSong(page, 'One line at the top');
    for (const words of ['Two', 'Three', 'Four', 'Five', 'Six by the bottom']) {
      await page.keyboard.press('Enter');
      await page.keyboard.type(words);
    }
    await chordsMode(page);
    const lines = page.getByTestId('chord-line');
    await expect(lines).toHaveCount(6);
    const picker = page.getByTestId('chord-picker');
    await lines.first().click({ position: { x: 6, y: 30 } });
    await expect(picker).toBeVisible();
    await page.waitForTimeout(800);
    expect((await picker.boundingBox())!.y).toBeGreaterThan((await lines.first().boundingBox())!.y);
    const last = lines.last();
    await last.click({ position: { x: 6, y: 30 } });
    await expect(picker).toContainText('Six');
    await page.waitForTimeout(800);
    const box = (await picker.boundingBox())!;
    const line = (await last.boundingBox())!;
    // Above the line, the whole first view, its chips on screen.
    expect(box.y + box.height).toBeLessThanOrEqual(line.y + 1);
    expect(box.height).toBeGreaterThan(200);
    await expect(chip(page, 'G').first()).toBeInViewport({ ratio: 1 });
    await chip(page, 'G').first().click();
    await expect(pills(page)).toHaveCount(1);
  });

  test('Build your own opens in the popover and places its chord', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await tapLetter(page, 0);
    const picker = page.getByTestId('chord-picker');
    await expect(picker).toBeVisible();
    await page.getByTestId('picker-build').click();
    await page.getByTestId('picker-root').filter({ hasText: /^A$/ }).click();
    await expect(page.getByTestId('picker-place')).toHaveText('Place A');
    await page.getByTestId('picker-place').scrollIntoViewIfNeeded();
    await page.getByTestId('picker-place').click();
    await expect(pills(page)).toHaveText('A');
  });

  test('nudge a chord along the line', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await placeAt(page, 0, 'G');
    await pills(page).click();
    await expect(page.getByTestId('chord-edit')).toBeVisible();
    await expect(page.getByTestId('nudge-left')).toBeDisabled();
    const x0 = await pillX(pills(page));
    await page.getByTestId('nudge-right').click();
    await page.getByTestId('nudge-right').click();
    await expect.poll(() => pillX(pills(page))).toBeGreaterThan(x0 + 4);
    await page.getByTestId('nudge-left').click();
    await page.getByTestId('nudge-left').click();
    await expect.poll(() => pillX(pills(page))).toBeCloseTo(x0, 0);
    await expect(page.getByTestId('nudge-left')).toBeDisabled();

    // A letter that already has a chord is not free.
    await page.getByTestId('chord-edit').getByLabel('Done editing chord').click();
    await placeAt(page, 3, 'C');
    await expect(pills(page)).toHaveCount(2);
    await pills(page).first().click({ position: { x: 3, y: 10 } });
    for (let i = 0; i < 3; i++) await page.getByTestId('nudge-right').click();
    await expect(page.getByTestId('toast')).toContainText('Another chord is already there');
    await expect(pills(page)).toHaveCount(2);
  });

  // Owner, 2026-12-06: two chords on letters side by side drew one pill half under the other.
  test('chords on letters side by side never overlap, in either mode', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await placeAt(page, 0, 'G');
    await placeAt(page, 1, 'C');
    await placeAt(page, 2, 'Am');
    await expect(pills(page)).toHaveCount(3);
    await expectNoOverlap(pills(page));
    await page.getByTestId('mode-lyrics').click();
    await expect(pills(page)).toHaveCount(3);
    await expectNoOverlap(pills(page));
  });

  test('swap a chord', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await placeAt(page, 6, 'G');
    const x0 = await pillX(pills(page));
    await pills(page).click();
    await page.getByTestId('chord-swap').click();
    await expect(page.getByTestId('chord-picker')).toContainText('Swap chord');
    await chip(page, 'C').first().click();
    await expect(pills(page)).toHaveCount(1);
    await expect(pills(page)).toHaveText('C');
    expect(Math.abs((await pillX(pills(page))) - x0)).toBeLessThanOrEqual(2);
  });

  test('remove a chord and bring it back with Undo', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await placeAt(page, 6, 'G');
    const x0 = await pillX(pills(page));
    await pills(page).click();
    await page.getByTestId('chord-delete').click();
    await expect(page.getByTestId('toast')).toContainText('Chord removed. Undo brings it back.');
    await expect(pills(page)).toHaveCount(0);
    await page.getByTestId('toast-undo').click();
    await expect(pills(page)).toHaveCount(1);
    await expect(pills(page)).toHaveText('G');
    expect(Math.abs((await pillX(pills(page))) - x0)).toBeLessThanOrEqual(2);
  });

  test('Undo takes back a run of nudges, then the chord', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await placeAt(page, 0, 'G');
    const x0 = await pillX(pills(page));
    await pills(page).click();
    await page.getByTestId('nudge-right').click();
    await page.getByTestId('nudge-right').click();
    await expect.poll(() => pillX(pills(page))).toBeGreaterThan(x0 + 4);
    const x1 = await pillX(pills(page));

    await page.getByTestId('undo').click();
    await expect(page.getByTestId('chord-edit')).toHaveCount(0);
    await expect.poll(() => pillX(pills(page))).toBeCloseTo(x0, 0);
    await page.getByTestId('undo').click();
    await expect(pills(page)).toHaveCount(0);
    await page.getByTestId('redo').click();
    await expect(pills(page)).toHaveCount(1);
    await expect.poll(() => pillX(pills(page))).toBeCloseTo(x0, 0);
    await page.getByTestId('redo').click();
    await expect.poll(() => pillX(pills(page))).toBeCloseTo(x1, 0);
  });

  test('the header Undo brings back a removed chord and clears the toast', async ({ page }) => {
    await newSong(page);
    await chordsMode(page);
    await placeAt(page, 6, 'G');
    await pills(page).click();
    await page.getByTestId('chord-delete').click();
    await expect(page.getByTestId('toast')).toBeVisible();
    await expect(pills(page)).toHaveCount(0);
    await page.getByTestId('undo').click();
    await expect(pills(page)).toHaveCount(1);
    await expect(page.getByTestId('toast')).toHaveCount(0);
  });

  test('typing before a chord keeps it on its letter, and it survives a reload', async ({ page }) => {
    await newSong(page);
    await page.getByTestId('song-title').fill('Planets');
    await chordsMode(page);
    await placeAt(page, 6, 'G'); // the "p" of "planets"
    await page.getByTestId('mode-lyrics').click();
    await expect(page.getByTestId('lyric-line')).toBeVisible();
    await expect(pills(page)).toHaveCount(1);

    const field = page.getByTestId('lyric-line').first();
    await field.click();
    await page.keyboard.press('Home');
    await page.keyboard.type('Big ');
    await expect(field).toHaveValue('Big ' + LINE);
    // Where the browser draws the "p" of "planets" now (the mirror has the same text and wrap).
    const letterX = () =>
      page.getByTestId('lyric-mirror').first().evaluate((el, n) => {
        const text = el.firstChild as Text;
        const range = document.createRange();
        range.setStart(text, n);
        range.setEnd(text, n + 1);
        return range.getBoundingClientRect().left;
      }, 10);
    await expect.poll(async () => Math.abs((await pillX(pills(page))) + 3 - (await letterX()))).toBeLessThanOrEqual(2);

    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
    await page.reload();
    await page.getByTestId('song-row').click();
    await chordsMode(page);
    await expect(pills(page)).toHaveText('G');
    await pills(page).click();
    await expect(page.getByTestId('chord-edit')).toContainText('on planets');
  });

  test('a wrapped line takes a chord on the first letter of its second row', async ({ page }) => {
    await newSong(
      page,
      'Walking down the quiet river road at dawn I carry every little word I never said',
    );
    await chordsMode(page);
    const line = page.getByTestId('chord-line').first();
    // The first word of the second visual line, found from where the browser drew each letter.
    const word = await line.evaluate((el) => {
      const text = el.firstChild as Text;
      const range = document.createRange();
      const top = (i: number) => {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        return range.getBoundingClientRect().top;
      };
      const first = top(0);
      let i = 0;
      while (i < text.length && top(i) - first < 10) i++;
      const end = text.data.indexOf(' ', i);
      return text.data.slice(i, end === -1 ? undefined : end);
    });
    expect(word.length).toBeGreaterThan(0);
    // 4px padding, then one 60px row, then the middle of the second.
    await line.click({ position: { x: 1, y: 4 + 60 + 30 } });
    await page.getByTestId('picker-build').click();
    await page.getByTestId('picker-root').filter({ hasText: /^E$/ }).click();
    await page.getByTestId('picker-place').click();
    await expect(pills(page)).toHaveText('E');
    await pills(page).click();
    await expect(page.getByTestId('chord-edit')).toContainText(`on ${word}`);
  });
});

test('back up my songs downloads one zip with a file per song', async ({ page }) => {
  await page.getByTestId('menu').click();
  await expect(page.getByTestId('backup')).toBeDisabled();
  // Under the menu, which is as tall as the middle of the screen.
  await page.getByLabel('Close menu').click({ position: { x: 20, y: 800 } });
  await expect(page.getByTestId('menu-sheet')).toHaveCount(0);
  await createSong(page, 'Morning Light', 'First line\nSecond line');
  await createSong(page, 'AC/DC tribute', 'Loud line');

  await page.getByTestId('menu').click();
  const downloading = page.waitForEvent('download');
  await page.getByTestId('backup').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^My Songs \d{4}-\d{2}-\d{2}\.zip$/);

  const zip = unzipSync(new Uint8Array(readFileSync(await download.path())));
  const folder = download.suggestedFilename().replace(/\.zip$/, '');
  expect(Object.keys(zip).sort()).toEqual([`${folder}/AC-DC tribute.json`, `${folder}/Morning Light.json`]);
  const song = JSON.parse(strFromU8(zip[`${folder}/Morning Light.json`]!));
  expect(song).toMatchObject({ title: 'Morning Light', schemaVersion: 1 });
  expect(JSON.stringify(song)).toContain('Second line');
  await expect(page.getByTestId('menu-sheet')).toHaveCount(0);
});

test('bring songs back in from the backup zip, and a second time changes nothing', async ({ page }) => {
  await createSong(page, 'Morning Light', 'First line\nSecond line');
  await createSong(page, 'Evening Song', 'Low line');

  await page.getByTestId('menu').click();
  const downloading = page.waitForEvent('download');
  await page.getByTestId('backup').click();
  const zipPath = await (await downloading).path();

  await page.getByLabel('Delete Morning Light').click();
  await expect(page.getByTestId('song-row')).toHaveCount(1);
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 10_000 });

  const bringIn = async () => {
    await page.getByTestId('menu').click();
    const choosing = page.waitForEvent('filechooser');
    await page.getByTestId('restore').click();
    await (await choosing).setFiles(zipPath);
  };
  await bringIn();
  await expect(page.getByTestId('toast')).toHaveText('Added 1 song');
  await expect(page.getByTestId('song-row')).toHaveCount(2);

  await page.reload();
  await page.getByText('Morning Light').click();
  await expectLines(page, ['First line', 'Second line']);
  await page.getByTestId('back').click();

  await bringIn();
  await expect(page.getByTestId('toast')).toHaveText('Every song was already here');
  await expect(page.getByTestId('song-row')).toHaveCount(2);
});

test('a file that is not a song is skipped and said so', async ({ page }) => {
  await page.getByTestId('menu').click();
  const choosing = page.waitForEvent('filechooser');
  await page.getByTestId('restore').click();
  await (await choosing).setFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
  await expect(page.getByTestId('toast')).toHaveText("Couldn't read 1 file");
  await expect(page.getByTestId('song-row')).toHaveCount(0);
});

test('export shows the lyrics and ChordPro text for the song', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('song-title').fill('Morning Light');
  await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-sheet')).toBeVisible();
  await expect(page.getByTestId('export-text')).toHaveValue('[Verse 1]\nFirst line\nSecond line');
  await page.getByTestId('export-format-chordpro').click();
  const text = await page.getByTestId('export-text').inputValue();
  expect(text.startsWith('{title: Morning Light}')).toBe(true);
  expect(text).toContain('{start_of_verse: Verse 1}');
  await page.getByTestId('export-close').click();
  await expect(page.getByTestId('export-sheet')).toHaveCount(0);
});

// Owner, 2026-12-06: a Sound prompt and a brief to paste into Google Flow Music.
test('export makes a Sound prompt and a brief, and copies the prompt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByTestId('new-song').click();
  await page.getByTestId('song-title').fill('Morning Light');
  await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
  await page.getByTestId('export').click();
  await page.getByTestId('export-format-prompt').click();
  await expect(page.getByTestId('export-sheet')).toContainText('One line for the Sound box of a music app');
  const prompt = await page.getByTestId('export-text').inputValue();
  expect(prompt).toContain('lead vocals');
  expect(prompt).not.toContain('\n');
  await page.getByTestId('export-copy').click();
  await expect(page.getByTestId('export-copy')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(prompt);
  await page.getByTestId('export-format-brief').click();
  const brief = await page.getByTestId('export-text').inputValue();
  expect(brief.startsWith('Song: Morning Light\n')).toBe(true);
  expect(brief).toContain('Structure: Verse 1');
  expect(brief.endsWith(`Prompt: ${prompt}`)).toBe(true);
});

test('export of an empty song has nothing to copy', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-text')).toHaveValue('');
  await expect(page.getByTestId('export-copy')).toBeDisabled();
  await expect(page.getByTestId('export-share')).toBeDisabled();
});

test('copy puts the lyrics on the clipboard and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByTestId('new-song').click();
  await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
  await page.getByTestId('export').click();
  // Owner, 2026-12-06: Copy sits on the top right corner of the text, as on a code block, on every tab.
  for (const tab of ['lyrics', 'chordpro', 'prompt', 'brief']) {
    await page.getByTestId(`export-format-${tab}`).click();
    const box = (await page.getByTestId('export-text').boundingBox())!;
    const copyBox = (await page.getByTestId('export-copy').boundingBox())!;
    expect(copyBox.y - box.y).toBeLessThan(16);
    expect(box.x + box.width - (copyBox.x + copyBox.width)).toBeLessThan(16);
  }
  await page.getByTestId('export-format-lyrics').click();
  await page.getByTestId('export-copy').click();
  await expect(page.getByTestId('export-copy')).toHaveText('Copied');
  // The button says it; no toast covers Share.
  await expect(page.getByTestId('toast')).toHaveCount(0);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('[Verse 1]\nFirst line\nSecond line');
});

// Saved versions (#35): History sheet, Save version, compare and partial restore.
async function newSongWithTwoLines(page: Page) {
  await page.getByTestId('new-song').click();
  await page.getByTestId('song-title').fill('Morning Light');
  await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
  await expectLines(page, ['First line', 'Second line']);
}

async function saveVersionNamed(page: Page, name: string) {
  await page.getByTestId('history').click();
  await page.getByTestId('version-name').fill(name);
  await page.getByTestId('version-save').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Version saved' })).toBeVisible();
}

test('save a version in History', async ({ page }) => {
  await newSongWithTwoLines(page);
  await page.getByTestId('history').click();
  await expect(page.getByTestId('history-sheet')).toBeVisible();
  await expect(page.getByText('No versions yet')).toBeVisible();
  await page.getByTestId('version-name').fill('First draft');
  await page.getByTestId('version-save').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Version saved' })).toBeVisible();
  const row = page.getByTestId('version-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('First draft');
  await expect(row).toContainText('Now');
  await expect(page.getByTestId('version-compare')).toHaveCount(0);
});

test('compare and restore a version, then undo', async ({ page }) => {
  await newSongWithTwoLines(page);
  await saveVersionNamed(page, 'First draft');
  await page.getByTestId('history-close').click();
  await expect(page.getByTestId('history-sheet')).toHaveCount(0);
  await page.getByTestId('lyric-line').nth(1).fill('Changed line');

  await page.getByTestId('history').click();
  await page.getByTestId('version-compare').click();
  await expect(page.getByTestId('compare')).toBeVisible();
  await expect(page.getByTestId('change-toggle')).toHaveCount(1);
  await expect(page.getByTestId('kept-count')).toHaveText('1 of 1 kept');
  await page.getByTestId('compare-restore').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Version restored' })).toBeVisible();
  await expect(page.getByTestId('compare')).toHaveCount(0);
  await expectLines(page, ['First line', 'Second line']);

  await page.getByTestId('history').click();
  const rows = page.getByTestId('version-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Restored from “First draft”');
  await expect(rows.nth(1)).toContainText('Your edits');
  await page.getByTestId('history-close').click();

  // One Undo brings the edit back.
  await page.getByTestId('undo').click();
  await expectLines(page, ['First line', 'Changed line']);
});

// Owner, 2026-12-06: the name field cut off its placeholder, the title wrapped beside the close button, and the
// sheet was short and crowded. These checks keep the History sheet roomy at phone and tablet sizes.
for (const { name, width, height } of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'small phone', width: 320, height: 568 },
  { name: 'tablet', width: 1024, height: 1366 },
]) {
  test(`the History sheet has room for everything on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await newSongWithTwoLines(page);
    await saveVersionNamed(page, 'A long version name that cannot fit on one line of a phone');
    await page.getByTestId('lyric-line').nth(1).fill('Changed line');
    await page.getByTestId('history-close').click();
    await page.getByTestId('history').click();
    await expect(page.getByTestId('version-row')).toHaveCount(1);

    // The name field is tall enough for its text and its padding.
    const field = page.getByTestId('version-name');
    const fits = await field.evaluate((el) => {
      const cs = getComputedStyle(el);
      const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
      return el.clientHeight >= line + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    });
    expect(fits).toBe(true);
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    // The title is one line and clear of the close button.
    const title = page.getByRole('heading', { name: 'History' });
    const titleBox = (await title.boundingBox())!;
    const lineHeight = await title.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    expect(titleBox.height).toBeLessThan(lineHeight * 1.5);
    await expectNoOverlap(page.getByRole('heading', { name: 'History' }).or(page.getByTestId('history-close')));

    // The sheet is not a short strip at the bottom of the screen.
    const sheet = (await page.getByTestId('history-panel').boundingBox())!;
    expect(sheet.height).toBeGreaterThanOrEqual(Math.min(height * 0.6, 600));

    // The whole row opens Compare (#89): it is a tap target of 44 pt or more, and the long name stays inside it,
    // clear of the chevron.
    const row = page.getByTestId('version-row').first();
    const rowBox = (await row.boundingBox())!;
    const compare = row.getByTestId('version-compare');
    const compareBox = (await compare.boundingBox())!;
    expect(compareBox.x + compareBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 0.5);
    expect(compareBox.height).toBeGreaterThanOrEqual(44);
    const nameBox = (await row.getByText(/A long version name/).boundingBox())!;
    expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
    await expectNoOverlap(row.getByText(/A long version name/).or(row.getByText('›')));
  });
}

test('skip all, then restore changes nothing', async ({ page }) => {
  await newSongWithTwoLines(page);
  await saveVersionNamed(page, 'First draft');
  await page.getByTestId('history-close').click();
  await page.getByTestId('lyric-line').nth(1).fill('Changed line');
  await page.getByTestId('history').click();
  await page.getByTestId('version-compare').click();
  await page.getByTestId('skip-all').click();
  await expect(page.getByTestId('kept-count')).toHaveText('0 of 1 kept');
  await page.getByTestId('compare-restore').click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Nothing kept, so nothing changed' })).toBeVisible();
  await expectLines(page, ['First line', 'Changed line']);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the picker and the details sheet still open and close', async ({ page }) => {
    await page.getByTestId('new-song').click();
    await page.getByTestId('lyric-line').first().fill('Paper planets');

    await page.getByTestId('details-open').click();
    await expect(page.getByTestId('details-sheet')).toBeVisible();
    await page.getByTestId('details-done').click();
    await expect(page.getByTestId('details-sheet')).toHaveCount(0);

    await page.getByTestId('mode-chords').click();
    const line = page.getByTestId('chord-line').first();
    await expect(line).toBeVisible();
    await line.click({ position: { x: 4, y: 20 } });
    await expect(page.getByTestId('chord-picker')).toBeVisible();
    await page.getByTestId('picker-close').click();
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
  });
});

test.describe('layouts', () => {
  test('two panes at 1180x820: open, new, delete', async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto('/');
    await expect(page.getByTestId('library')).toBeVisible();
    await expect(page.getByTestId('no-song-open')).toBeVisible();
    await expect(page.getByTestId('no-song-open')).toHaveText('Pick a song, or start a new one.');

    // New song opens on the right, and the list stays.
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await expect(page.getByTestId('library')).toBeVisible();
    await expect(page.getByTestId('back')).toHaveCount(0);
    await page.getByTestId('song-title').fill('Morning Light');
    await page.getByTestId('lyric-line').first().fill('First line');

    // A second song: the first one is saved and listed.
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Evening Rain');
    await page.getByTestId('lyric-line').first().fill('Other line');
    await expect(page.getByTestId('song-row')).toHaveCount(2);

    await page.getByRole('button', { name: 'Open Morning Light' }).click();
    await expect(page.getByTestId('song-title')).toHaveValue('Morning Light');
    await expect(page.getByRole('button', { name: 'Open Morning Light' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('song-row')).toHaveCount(2);

    // Delete the open song: the pane empties, and Undo brings the row back without opening it.
    await page.getByLabel('Delete Morning Light').click();
    await expect(page.getByTestId('no-song-open')).toBeVisible();
    await expect(page.getByTestId('song-row')).toHaveCount(1);
    await page.getByTestId('toast-undo').click();
    await expect(page.getByTestId('song-row')).toHaveCount(2);
    await expect(page.getByTestId('no-song-open')).toBeVisible();
  });

  test('narrowing keeps the open song', async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('song-title').fill('Morning Light');
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(page.getByTestId('library')).toHaveCount(0);
    await expect(page.getByTestId('song-title')).toHaveValue('Morning Light');
    await expect(page.getByTestId('back')).toBeVisible();
  });

  test('one pane at 820x1180 uses the wide column', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/');
    await expect(page.getByTestId('library')).toBeVisible();
    await expect(page.getByTestId('no-song-open')).toHaveCount(0);
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('library')).toHaveCount(0);
    const box = await page.getByTestId('song-title').boundingBox();
    expect(box!.width).toBeGreaterThan(560);
    expect(box!.width).toBeLessThanOrEqual(680);
  });
});

test('print is enabled for a song with words and disabled for an empty one', async ({ page }) => {
  await page.getByTestId('new-song').click();
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-print')).toBeVisible();
  await expect(page.getByTestId('export-print')).toBeDisabled();
  await page.getByTestId('export-close').click();
  await page.getByTestId('lyric-line').first().fill('First line');
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-print')).toBeEnabled();
});

test('the helper button shows only while the helper is on and has a key', async ({ page }) => {
  const openEditor = async () => {
    await page.getByTestId('new-song').click();
    await expect(page.getByTestId('editor')).toBeVisible();
  };
  const closeEditor = async () => {
    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
  };

  // Off by default: no helper button in the editor, no key field in Settings.
  await openEditor();
  await expect(page.getByTestId('helper-button')).toHaveCount(0);
  await closeEditor();
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('helper-switch').getByRole('switch')).not.toBeChecked();
  await expect(page.getByTestId('helper-key')).toHaveCount(0);

  // On, with a key: the button shows and opens its sheet.
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await expect(page.getByTestId('helper-switch').getByRole('switch')).toBeChecked();
  await page.getByTestId('helper-key').fill('sk-ant-fake-key-0000001234');
  await page.getByTestId('helper-key-save').click();
  // The field shows the saved key masked: dots, then the last 4 characters (owner, 2026-12-10).
  await expect(page.getByTestId('helper-key-tail')).toHaveText('••••••••1234');
  await expect(page.getByTestId('helper-key')).toHaveValue('');
  // A saved key locks the field and Save; Remove key comes first (owner, 2026-12-10).
  await expect(page.getByTestId('helper-key')).not.toBeEditable();
  await expect(page.getByTestId('helper-key-save')).toBeDisabled();
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('library')).toBeVisible();
  await openEditor();
  await page.getByTestId('helper-button').click();
  await expect(page.getByText('Start from a one-line idea.')).toBeVisible();
  await page.getByTestId('helper-close').click();
  await closeEditor();

  // Off again: the button is gone.
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await expect(page.getByTestId('helper-switch').getByRole('switch')).not.toBeChecked();
  await page.getByTestId('settings-back').click();
  await openEditor();
  await expect(page.getByTestId('helper-button')).toHaveCount(0);
});

test('the helper button needs a saved key, and goes when the key is removed', async ({ page }) => {
  const sw = page.getByTestId('helper-switch').getByRole('switch');
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await sw.click({ force: true });
  await expect(sw).toBeChecked();
  // Switch on, no key: no button.
  await page.getByTestId('settings-back').click();
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('helper-button')).toHaveCount(0);
  await page.getByTestId('back').click();

  // A short key is refused.
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-key').fill('sk-short');
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-note')).toHaveText('This does not look like an Anthropic key.');
  await page.getByTestId('helper-key').fill('sk-ant-fake-key-0000001234');
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-key-tail')).toContainText('1234');
  await page.getByTestId('settings-back').click();
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('helper-button')).toBeVisible();
  await page.getByTestId('back').click();

  // Remove the key with the switch still on: the button is gone.
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-key-remove').click();
  await expect(page.getByTestId('helper-note')).toHaveText('Key removed');
  await expect(page.getByTestId('helper-key-tail')).toHaveCount(0);
  await expect(page.getByTestId('helper-key')).toHaveAttribute('placeholder', 'Paste your key');
  await expect(page.getByTestId('helper-key')).toBeEditable();
  await expect(sw).toBeChecked();
  await page.getByTestId('settings-back').click();
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('helper-button')).toHaveCount(0);
});

// The song chat (#63). A test model stands in for Anthropic: the page asks `__VV_E2E_PROVIDER__`, so nothing leaves the page.
type Reply = string | { ok: false; code: string };
const draft = JSON.stringify({
  summary: 'Here is a first verse and a chorus about the drive home.',
  song: {
    title: 'Drive Home',
    sections: [
      { id: 's1', kind: 'verse', name: 'Verse 1', lines: ['The [G]road is long', 'The [C]radio is low'] },
      { ref: 'n1', kind: 'chorus', name: 'Chorus', lines: ['Take me [D]home tonight'] },
    ],
    arrangement: ['s1', 'n1'],
  },
});

async function openChatOnNewSong(page: Page, replies: Reply[], options: { reducedMotion?: boolean } = {}) {
  if (options.reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((script) => {
    const g = globalThis as unknown as { __VV_E2E_REQUESTS__: unknown[]; __VV_E2E_PROVIDER__: unknown };
    g.__VV_E2E_REQUESTS__ = [];
    let next = 0;
    g.__VV_E2E_PROVIDER__ = {
      async send(req: unknown) {
        g.__VV_E2E_REQUESTS__.push(req);
        const reply = script[Math.min(next++, script.length - 1)];
        return typeof reply === 'string' ? { ok: true, text: reply } : reply;
      },
    };
  }, replies);
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('helper-key').fill('sk-ant-fake-key-0000001234');
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-key-tail')).toContainText('1234');
  await page.getByTestId('settings-back').click();
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('helper-button').click();
}

async function ask(page: Page, text: string) {
  await page.getByTestId('helper-ask').fill(text);
  await page.getByTestId('helper-send').click();
}

const sentMessages = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { __VV_E2E_REQUESTS__: { messages: { role: string; content: string }[] }[] }).__VV_E2E_REQUESTS__.map((r) => r.messages));

test('the song chat starts an empty song, and Apply is one Undo', async ({ page }) => {
  await openChatOnNewSong(page, [draft]);
  await ask(page, 'a song about the drive home');
  await expect(page.getByTestId('helper-review-bar')).toBeVisible();
  // The sheet is closed and the song is read-only behind the review.
  await expect(page.getByTestId('helper-sheet')).toHaveCount(0);
  await expect(page.getByTestId('helper-play-status')).toContainText('Showing change');
  await page.getByTestId('helper-keep-all').click();
  await expect(page.getByTestId('helper-kept-count')).toContainText('5 of 5 kept');
  await page.getByTestId('helper-apply').click();

  await expect(page.getByTestId('helper-review-bar')).toHaveCount(0);
  await expect(page.getByTestId('song-title')).toHaveValue('Drive Home');
  await expect(page.getByTestId('section-name')).toHaveText(['Verse 1', 'Chorus']);
  await expectLines(page, ['The road is long', 'The radio is low', 'Take me home tonight']);
  await expect(page.getByTestId('chord-pill')).toHaveCount(3);

  await page.getByTestId('undo').click();
  await expect(page.getByTestId('song-title')).toHaveValue('');
  await expect(page.getByTestId('section-name')).toHaveText(['Verse 1']);
  await expectLines(page, ['']);
  await expect(page.getByTestId('chord-pill')).toHaveCount(0);
  await expect(page.getByTestId('undo')).toBeDisabled();
});

// Owner, 2026-12-10, on 669a8ed: after two long turns the Ask box fell below the sheet, so nothing could be typed.
test('after many long turns the Ask box stays in the sheet and on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const long = 'I read the whole song and nothing needs a change yet. '.repeat(6).trim();
  await openChatOnNewSong(page, [JSON.stringify({ summary: long, song: { sections: [] } })]);
  for (let i = 1; i <= 3; i++) {
    await ask(page, `Request ${i}: make the verse about a long drive home at night, with the radio on`);
    await expect(page.getByTestId('helper-summary')).toHaveCount(i);
  }
  const box = (await page.getByTestId('helper-ask').boundingBox())!;
  const send = (await page.getByTestId('helper-send').boundingBox())!;
  const sheet = (await page.getByTestId('helper-sheet').boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(96);
  expect(send.y + send.height).toBeLessThanOrEqual(664);
  expect(send.y + send.height).toBeLessThanOrEqual(sheet.y + sheet.height + 0.5);
  // The newest answer shows: the turns scroll to the end.
  await expect(page.getByTestId('helper-summary').last()).toBeInViewport();
  await page.getByTestId('helper-ask').fill('one more');
  await expect(page.getByTestId('helper-ask')).toHaveValue('one more');
});

test('a follow-up request sends the earlier turns', async ({ page }) => {
  await openChatOnNewSong(page, [draft, JSON.stringify({ summary: 'Nothing to change.', song: { sections: [] } })]);
  await ask(page, 'a song about the drive home');
  await page.getByTestId('helper-discard').click();
  await expect(page.getByTestId('helper-review-bar')).toHaveCount(0);
  await expect(page.getByTestId('song-title')).toHaveValue('');

  await page.getByTestId('helper-button').click();
  await expect(page.getByTestId('helper-request')).toHaveText('a song about the drive home');
  await expect(page.getByTestId('helper-summary')).toContainText('first verse and a chorus');
  await ask(page, 'make it sadder');
  await expect(page.getByTestId('helper-summary')).toHaveCount(2);

  const [first, second] = await sentMessages(page);
  expect(first).toHaveLength(1);
  expect(second).toHaveLength(3);
  expect(second![0]).toEqual({ role: 'user', content: 'a song about the drive home' });
  expect(second![1]!.role).toBe('assistant');
  expect(second![2]!.content).toContain('make it sadder');
});

test('with reduced motion the review shows every change at once', async ({ page }) => {
  await openChatOnNewSong(page, [draft], { reducedMotion: true });
  await ask(page, 'a song about the drive home');
  await expect(page.getByTestId('helper-review-bar')).toBeVisible();
  await expect(page.getByTestId('helper-play-status')).toHaveText('Tap a change to keep or skip it');
  await expect(page.getByTestId('helper-change')).toHaveCount(6);
  await expect(page.getByTestId('helper-change').last()).toHaveCSS('opacity', '1');
  await page.getByTestId('helper-skip-all').click();
  await expect(page.getByTestId('helper-kept-count')).toContainText('0 of 5 kept');
  await page.getByTestId('helper-apply').click();
  await expect(page.getByTestId('song-title')).toHaveValue('');
  await expect(page.getByTestId('section-name')).toHaveText(['Verse 1']);
});

test('the song chat says so when there is no connection', async ({ page }) => {
  await openChatOnNewSong(page, [{ ok: false, code: 'offline' }]);
  await ask(page, 'a song about the drive home');
  await expect(page.getByTestId('helper-error')).toHaveText('No connection. Try again when you are online.');
  await expect(page.getByTestId('helper-review-bar')).toHaveCount(0);
  await expect(page.getByTestId('helper-ask')).toHaveValue('a song about the drive home');
});

// Helper tools (#64). The same test model; each reply is scripted. Tools never change the song.
test.describe('helper tools', () => {
  const LINE = 'Streetlights hum like a radio song';
  async function openTools(page: Page, replies: Reply[]) {
    await openChatOnNewSong(page, replies);
    await page.getByTestId('helper-close').click();
    await page.getByTestId('lyric-line').first().fill(LINE);
    await page.getByTestId('helper-button').click();
  }
  const requests = (page: Page) => page.evaluate(() => (globalThis as unknown as { __VV_E2E_REQUESTS__: { tier?: string; messages: { content: string }[] }[] }).__VV_E2E_REQUESTS__);

  test('Feedback shows strengths, questions and a tip', async ({ page }) => {
    await openTools(page, [JSON.stringify({ strengths: ['"Streetlights hum" paints a picture.'], questions: ['Where does the night go next?'], tip: 'Try a longer last line.' })]);
    await page.getByTestId('helper-tab-feedback').click();
    await page.getByTestId('helper-run-feedback').click();
    await expect(page.getByTestId('helper-strengths')).toContainText('paints a picture');
    await expect(page.getByTestId('helper-questions')).toContainText('Where does the night go next?');
    await expect(page.getByTestId('helper-tip')).toContainText('Try a longer last line.');
    expect((await requests(page))[0]!.tier).toBe('default');
    await expect(page.getByTestId('lyric-line').first()).toHaveValue(LINE);
  });

  test('Rhymes uses the fast model, and a repeat word comes from the cache', async ({ page }) => {
    await openTools(page, [JSON.stringify({ perfect: ['dome', 'foam'], near: ['phone'], related: ['house'] })]);
    await page.getByTestId('helper-tab-rhymes').click();
    // The field starts from the last word of the last tapped line; type our own.
    await page.getByTestId('helper-rhyme-input').fill('Home');
    await page.getByTestId('helper-run-rhymes').click();
    await expect(page.getByTestId('helper-result-rhymes')).toContainText('Rhymes with “home”');
    await expect(page.getByTestId('helper-rhyme-word')).toHaveText(['dome', 'foam', 'phone', 'house']);
    expect((await requests(page))[0]!.tier).toBe('fast');
    await page.getByTestId('helper-rhyme-input').fill('home');
    await page.getByTestId('helper-run-rhymes').click();
    await expect(page.getByTestId('helper-result-rhymes')).toContainText('dome');
    expect(await requests(page)).toHaveLength(1);
    await expect(page.getByTestId('lyric-line').first()).toHaveValue(LINE);
  });

  test('Line check shows the syllables and a note', async ({ page }) => {
    await openTools(page, [JSON.stringify({ sections: [{ lines: [{ syllables: 8, note: 'Longer than the line before it.' }] }] })]);
    await page.getByTestId('helper-tab-lines').click();
    await page.getByTestId('helper-run-lines').click();
    await expect(page.getByTestId('helper-line-row')).toHaveCount(1);
    await expect(page.getByTestId('helper-line-row')).toContainText(LINE);
    await expect(page.getByTestId('helper-line-row')).toContainText('8');
    await expect(page.getByTestId('helper-line-row')).toContainText('Longer than the line before it.');
    await expect(page.getByTestId('lyric-line').first()).toHaveValue(LINE);
  });

  test('Chord ideas show in the chord picker as Helper ideas, and a tap places one', async ({ page }) => {
    await openTools(page, [JSON.stringify({ key: 'G major', ideas: [{ chords: ['G', 'Em', 'C'], feel: 'warm and safe' }, { chords: ['bad chord!', 'D'], feel: 'open' }] })]);
    await page.getByTestId('helper-tab-chords').click();
    await expect(page.getByTestId('helper-line-chosen')).toHaveText(LINE);
    await page.getByTestId('helper-run-chords').click();
    await expect(page.getByTestId('helper-result-chords')).toContainText('Sounds like G major');
    await expect(page.getByTestId('helper-result-chords')).toContainText('warm and safe');
    await page.getByTestId('helper-close').click();

    await page.getByTestId('mode-chords').click();
    const line = page.getByTestId('chord-line').first();
    await expect(line).toBeVisible();
    const at = await line.evaluate((el) => {
      const text = el.firstChild as Text;
      const range = document.createRange();
      range.setStart(text, 0);
      range.setEnd(text, 1);
      const r = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 };
    });
    await line.click({ position: at });
    await expect(page.getByTestId('helper-ideas')).toContainText('Helper ideas');
    await expect(page.getByTestId('helper-idea')).toHaveText(['G', 'Em', 'C', 'D']);
    await page.getByTestId('helper-idea').filter({ hasText: /^Em$/ }).click();
    await expect(page.getByTestId('chord-picker')).toHaveCount(0);
    await expect(page.getByTestId('chord-pill')).toHaveText('Em');
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('chord-pill')).toHaveCount(0);
    await page.getByTestId('mode-lyrics').click();
    await expect(page.getByTestId('lyric-line').first()).toHaveValue(LINE);
  });

  test('a bad tool reply shows the error copy', async ({ page }) => {
    await openTools(page, ['I could not do that.']);
    await page.getByTestId('helper-tab-feedback').click();
    await page.getByTestId('helper-run-feedback').click();
    await expect(page.getByTestId('helper-error')).toHaveText("That didn't work. Try again, or word it a little differently.");
    await expect(page.getByTestId('helper-result-feedback')).toHaveCount(0);
  });

  test('a tool says what is missing before it asks the model', async ({ page }) => {
    await openChatOnNewSong(page, ['{}']);
    await page.getByTestId('helper-tab-feedback').click();
    await page.getByTestId('helper-run-feedback').click();
    await expect(page.getByTestId('helper-error')).toHaveText('Write a few lines first');
    expect(await requests(page)).toHaveLength(0);
  });
});

test.describe('My Songs keeps its title row and version line on screen (#129)', () => {
  const song = (n: number) => ({
    name: `song-${n}.json`,
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        id: `pin-${n}`,
        title: `Pinned song ${n}`,
        sections: { s1: { id: 's1', kind: 'verse', name: 'Verse 1', lines: [{ id: 'l1', text: `Line ${n}`, chords: [] }] } },
        arrangement: [{ id: 'o1', sectionId: 's1' }],
        key: '',
        bpm: null,
        updatedAt: 1796472060000 - n * 60_000,
        schemaVersion: 1,
      }),
    ),
  });

  const inView = async (page: Page, el: Locator) => {
    const box = (await el.boundingBox())!;
    const view = page.viewportSize()!;
    expect(box.y, 'top edge on screen').toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, 'bottom edge on screen').toBeLessThanOrEqual(view.height + 0.5);
  };

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1180, height: 820 },
  ]) {
    test(`at ${viewport.width}x${viewport.height}, scrolled to the end`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.getByTestId('menu').click();
      const choosing = page.waitForEvent('filechooser');
      await page.getByTestId('restore').click();
      await (await choosing).setFiles(Array.from({ length: 30 }, (_, i) => song(i + 1)));
      await expect(page.getByTestId('song-row')).not.toHaveCount(0);

      await expect(page.getByTestId('song-row')).toHaveCount(30);
      await page.getByTestId('song-row').first().hover();
      await page.mouse.wheel(0, 20_000);
      const last = page.getByTestId('song-row').getByText('Pinned song 30');
      await expect(last).toBeInViewport({ ratio: 1 });

      const title = page.getByRole('heading', { name: 'My Songs' });
      await inView(page, title);
      await inView(page, page.getByTestId('menu'));
      await inView(page, page.getByTestId('build-label'));

      // The last song is not under the title row or the version line.
      const row = (await page.getByTestId('song-row').filter({ hasText: 'Pinned song 30' }).boundingBox())!;
      const head = (await page.getByTestId('library-head').boundingBox())!;
      const foot = (await page.getByTestId('library-foot').boundingBox())!;
      expect(row.y).toBeGreaterThanOrEqual(head.y + head.height - 0.5);
      expect(row.y + row.height).toBeLessThanOrEqual(foot.y + 0.5);

      // The menu still opens from the small title row.
      await page.getByTestId('menu').click();
      await expect(page.getByTestId('menu-sheet')).toBeVisible();
    });
  }
});
