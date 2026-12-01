import { expect, test } from '@playwright/test';

// The #33 chords spike screen (throwaway, removed by #34), reached by a long-press on "My Songs".
test('the chords spike draws chords over wrapped lines and turns taps into offsets', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('library-heading').click({ delay: 1000 });
  await expect(page.getByText('Chords spike (#33)')).toBeVisible();
  await expect(page.getByTestId('chord-pill').first()).toBeVisible();

  // The mirror wraps like the field: the long sample takes as many lines in both.
  const long = page.getByTestId('lyric-mirror').nth(1);
  const field = page.getByTestId('lyric-line').nth(1);
  expect(Math.round((await long.boundingBox())!.height)).toBe(Math.round((await field.boundingBox())!.height));

  await page.getByTestId('spike-mode').click();
  const line = page.getByTestId('chord-line').first();
  await line.click({ position: { x: 2, y: 34 } });
  await expect(page.getByTestId('spike-last-tap')).toHaveText('Last tap: offset 0 ("H")');

  await page.getByTestId('spike-long').click();
  await expect(page.getByTestId('spike-cost')).toHaveText(/Laid out 60 lines in A: \d+ ms · B: \d+ ms/, { timeout: 30_000 });

  await page.getByTestId('spike-back').click();
  await expect(page.getByTestId('library')).toBeVisible();
});
