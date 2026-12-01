import { expect, test } from '@playwright/test';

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
