import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// The Band card on the Sound tab (#214, epic #211).

async function newSong(page: Page, title: string) {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('song-title').fill(title);
  await page.getByTestId('lyric-line').first().fill(`${title} line`);
  await page.getByTestId('mode-sound').click();
}

async function addPlayer(page: Page, row: number, instrument: string, qualities: string) {
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').nth(row).fill(instrument);
  await page.getByTestId('player-qualities').nth(row).fill(qualities);
}

async function open(page: Page, title: string) {
  await page.getByTestId('song-row').filter({ hasText: title }).click();
  await page.getByTestId('mode-sound').click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('R1: a band saved in one song is picked in another, and one edit shows in both', async ({ page }) => {
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'fingerpicked nylon guitar', 'warm');
  await addPlayer(page, 1, 'brushed drums', 'soft');
  await page.getByTestId('player-name').first().fill('Nava');
  await page.getByTestId('band-save-as').click();
  await page.getByTestId('band-name-input').fill('The Porch');
  await page.getByTestId('band-save').click();
  await expect(page.getByTestId('band-name')).toHaveText('The Porch');
  await expect(page.getByTestId('band-used')).toHaveText('Used in 1 song');
  // The link is one Undo step; the band stays saved.
  await page.getByLabel('Undo').click();
  await expect(page.getByTestId('band-name')).toHaveCount(0);
  await expect(page.getByTestId('instrument-input')).toHaveCount(2);
  await page.getByLabel('Redo').click();
  await expect(page.getByTestId('band-name')).toHaveText('The Porch');
  await page.getByTestId('back').click();

  await newSong(page, 'Song B');
  await addPlayer(page, 0, 'cello', '');
  await page.getByTestId('band-choose').click();
  await page.getByTestId('band-option').filter({ hasText: 'The Porch' }).click();
  const preview = page.getByTestId('sound-preview');
  await expect(preview).toContainText('fingerpicked nylon guitar (warm), brushed drums (soft)');
  await expect(preview).not.toContainText('cello');
  await expect(preview).not.toContainText('Nava');
  await expect(page.getByTestId('band-used')).toHaveText('Used in 2 songs');

  // "This song's own players" gives them back; then the band again.
  await page.getByTestId('band-change').click();
  await page.getByTestId('band-own').click();
  await expect(preview).toContainText('cello');
  await page.getByTestId('band-choose').click();
  await page.getByTestId('band-option').click();
  await page.getByTestId('player-qualities').first().fill('slow and dry');
  await expect(preview).toContainText('fingerpicked nylon guitar (slow and dry)');
  await page.getByTestId('back').click();

  await page.reload();
  await open(page, 'Song A');
  await expect(preview).toContainText('fingerpicked nylon guitar (slow and dry), brushed drums (soft)');
  await expect(page.getByTestId('band-used')).toHaveText('Used in 2 songs');
});

test('removing a player of a saved band asks first; an empty row goes at once', async ({ page }) => {
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'banjo', 'bright');
  await addPlayer(page, 1, 'cello', '');
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('band-save-as').click();
  await page.getByTestId('band-name-input').fill('The Porch');
  await page.getByTestId('band-save').click();
  const rows = page.getByTestId('player-row');
  // The blank player was not saved with the band.
  await expect(rows).toHaveCount(2);

  await page.getByTestId('instrument-remove').first().click();
  await expect(rows.first()).toContainText('Remove from the band? This changes every song that uses it.');
  await page.getByTestId('player-remove-keep').click();
  await expect(page.getByTestId('instrument-input').first()).toHaveValue('banjo');
  await page.getByTestId('instrument-remove').first().click();
  await page.getByTestId('player-remove-confirm').click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByTestId('instrument-input')).toHaveValue('cello');
  await expect(page.getByTestId('player-remove-confirm')).toHaveCount(0);

  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-remove').nth(1).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByTestId('player-remove-confirm')).toHaveCount(0);
});

test('R7: the Sound tab and the brief say Band, not Instruments', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'banjo', 'bright');
  await expect(page.getByTestId('band-card')).toBeVisible();
  await expect(page.getByTestId('sound-panel').getByText('Band', { exact: true })).toBeVisible();
  await expect(page.getByTestId('sound-panel').getByText(/instruments/i)).toHaveCount(0);
  await expect(page.getByPlaceholder(/instruments/i)).toHaveCount(0);
  await page.getByTestId('sound-copy-brief').click();
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  expect(brief).toContain('Band: banjo (bright)');
  expect(brief).not.toContain('Instruments:');
});

async function saveBand(page: Page, name: string) {
  await page.getByTestId('band-save-as').click();
  await page.getByTestId('band-name-input').fill(name);
  await page.getByTestId('band-save').click();
  await expect(page.getByTestId('band-name')).toHaveText(name);
}

test('R5: a band used by 2 songs is edited and deleted in Bands; both songs keep the players and the prompt', async ({ page }) => {
  await expect(page.getByTestId('bands-row')).toContainText('No bands yet');
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'fingerpicked nylon guitar', 'warm');
  await saveBand(page, 'The Porch');
  await page.getByTestId('back').click();
  await newSong(page, 'Song B');
  await page.getByTestId('band-choose').click();
  await page.getByTestId('band-option').click();
  await expect(page.getByTestId('band-used')).toHaveText('Used in 2 songs');
  await page.getByTestId('back').click();

  await page.getByTestId('bands-row').click();
  await expect(page.getByTestId('band-row-players')).toHaveText('fingerpicked nylon guitar');
  await expect(page.getByTestId('band-row-used')).toHaveText('Used in 2 songs');
  await page.getByTestId('band-row').click();
  await page.getByTestId('band-rename').fill('Night Bus');
  await page.getByTestId('band-rename').press('Enter');
  await page.getByTestId('player-qualities').fill('slow and dry');
  await expect(page.getByTestId('band-song')).toHaveCount(2);

  await page.getByTestId('band-delete').click();
  await expect(page.getByTestId('band-delete-question')).toContainText('Delete Night Bus? 2 songs keep its players as their own.');
  await page.getByTestId('band-delete-keep').click();
  await page.getByTestId('band-delete').click();
  await page.getByTestId('band-delete-confirm').click();
  await expect(page.getByTestId('bands-empty')).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('bands-row')).toContainText('No bands yet');

  await page.reload();
  const prompts: string[] = [];
  for (const title of ['Song A', 'Song B']) {
    await open(page, title);
    await expect(page.getByTestId('instrument-input')).toHaveValue('fingerpicked nylon guitar');
    await expect(page.getByTestId('player-qualities')).toHaveValue('slow and dry');
    await expect(page.getByTestId('sound-preview')).toContainText('fingerpicked nylon guitar (slow and dry)');
    await expect(page.getByTestId('band-name')).toHaveCount(0);
    prompts.push(await page.getByTestId('sound-preview').innerText());
    await page.getByTestId('back').click();
  }
  expect(prompts[0]).toBe(prompts[1]);
});

test('Edit band on the card opens the band; Back returns to the song, and a delete there keeps its sound', async ({ page }) => {
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'banjo', 'bright');
  await saveBand(page, 'The Porch');
  await page.getByTestId('band-edit').click();
  await expect(page.getByTestId('band-rename')).toHaveValue('The Porch');
  await expect(page.getByTestId('band-songs-label')).toHaveText('Used in 1 song');
  await page.getByTestId('band-rename').fill('Loft');
  // Back with the name field still in use saves the name.
  await page.getByTestId('bands-screen').getByTestId('back').click();
  await expect(page.getByTestId('band-row')).toContainText('Loft');
  await page.getByTestId('bands-screen').getByTestId('back').click();
  await expect(page.getByTestId('bands-screen')).toHaveCount(0);
  await expect(page.getByTestId('band-name')).toHaveText('Loft');

  await page.getByTestId('band-edit').click();
  await page.getByTestId('band-delete').click();
  await page.getByTestId('band-delete-confirm').click();
  await expect(page.getByTestId('bands-empty')).toBeVisible();
  await page.getByTestId('bands-screen').getByTestId('back').click();
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('band-name')).toHaveCount(0);
  await expect(page.getByTestId('sound-preview')).toContainText('banjo (bright)');
});

test('a song opened from a band returns to the band; the menu opens Bands', async ({ page }) => {
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'banjo', '');
  await saveBand(page, 'The Porch');
  await page.getByTestId('back').click();
  await page.getByTestId('menu').click();
  await page.getByTestId('bands-menu').click();
  await page.getByTestId('band-row').click();
  await page.getByTestId('band-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('band-rename')).toHaveValue('The Porch');
});

test('tablet: Undo after a band delete gives the players, not the deleted band', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await newSong(page, 'Song A');
  await addPlayer(page, 0, 'banjo', 'bright');
  await saveBand(page, 'The Porch');
  await newSong(page, 'Song B');
  await page.getByTestId('band-choose').click();
  await page.getByTestId('band-option').click();
  // Song B has no players of its own: it leaves the band, then the band is deleted beside it.
  await page.getByTestId('band-change').click();
  await page.getByTestId('band-own').click();
  await expect(page.getByTestId('instrument-input')).toHaveCount(0);
  await page.getByTestId('bands-row').click();
  await page.getByTestId('band-row').click();
  await page.getByTestId('band-delete').click();
  await page.getByTestId('band-delete-confirm').click();
  await expect(page.getByTestId('bands-empty')).toBeVisible();
  await page.getByLabel('Undo', { exact: true }).last().click();
  await expect(page.getByTestId('sound-preview')).toContainText('banjo (bright)');
  await expect(page.getByTestId('band-name')).toHaveCount(0);
});
