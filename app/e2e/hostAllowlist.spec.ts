import { expect, test } from './fixtures';

// Proves the fixture fails a request to a host that is not allowed.
test('a request to another host fails the test', async ({ page }) => {
  test.fail();
  await page.goto('/');
  const request = page.waitForRequest('https://example.com/x');
  await page.evaluate(() => fetch('https://example.com/x').catch(() => undefined));
  await request;
});

test('opening a new song sends only allowed requests', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('song-title')).toBeVisible();
});
