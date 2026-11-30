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
    await page.getByTestId('section-text').first().fill('First line\nSecond line');
    await page.screenshot({ path: `e2e/screenshots/editor-${name}.png`, fullPage: true });
    await page.getByTestId('back').click();
    await expect(page.getByTestId('song-row')).toContainText('Morning Light');
    await page.screenshot({ path: `e2e/screenshots/library-${name}.png`, fullPage: true });
  });
}
