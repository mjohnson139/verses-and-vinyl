import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Streaming replies (epic #137, #158, rubric R9). A test model streams its words with a gate in the middle: the
// first words are sent, then the model waits until the test calls `__VV_E2E_RELEASE__`. So the test can look at the
// screen while the reply is still arriving. Nothing leaves the page.

const draft = JSON.stringify({ summary: 'Here is a first verse about the drive home.', song: { title: 'Drive Home', sections: [{ ref: 'n1', kind: 'verse', name: 'Verse 1', lines: ['The road is long'] }], arrangement: ['n1'] } });

async function install(page: Page) {
  await page.addInitScript((chatDraft) => {
    const g = globalThis as unknown as { __VV_E2E_RELEASE__: () => void; __VV_E2E_PROVIDER__: unknown };
    const gate = () => new Promise<void>((resolve) => (g.__VV_E2E_RELEASE__ = resolve));
    const pause = () => new Promise((r) => setTimeout(r, 20));
    const cut = chatDraft.indexOf('"song"');
    g.__VV_E2E_PROVIDER__ = {
      async send(req: { onText?: (d: string) => void }) {
        // The first words of the summary, then the gate, then the rest.
        req.onText?.(chatDraft.slice(0, 20));
        await pause();
        req.onText?.(chatDraft.slice(20, 40));
        await gate();
        req.onText?.(chatDraft.slice(40, cut));
        req.onText?.(chatDraft.slice(cut));
        return { ok: true, text: chatDraft };
      },
      async sendTools(req: { onText?: (d: string) => void }) {
        req.onText?.('I will look ');
        await pause();
        req.onText?.('at your songs.');
        await gate();
        req.onText?.(' All done.');
        return { ok: true, text: 'I will look at your songs. All done.', toolCalls: [], stop: 'end' };
      },
    };
  }, draft);
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('helper-key').fill('sk-ant-fake-key-0000001234');
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-key-tail')).toContainText('1234');
  await page.getByTestId('settings-back').click();
}

const release = (page: Page) => page.evaluate(() => (globalThis as unknown as { __VV_E2E_RELEASE__: () => void }).__VV_E2E_RELEASE__());

test('the song chat shows the first words of the summary before the reply ends (R9)', async ({ page }) => {
  await install(page);
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('helper-button').click();
  await page.getByTestId('helper-ask').fill('a song about the drive home');
  await page.getByTestId('helper-send').click();
  // Partial: the words so far are on screen, no JSON, and the helper is still working.
  await expect(page.getByTestId('helper-live')).toContainText('Here is a first verse');
  await expect(page.getByTestId('helper-live')).not.toContainText('{');
  await expect(page.getByTestId('helper-live')).not.toContainText('about the drive home.');
  await expect(page.getByTestId('helper-working')).toBeVisible();
  await release(page);
  await expect(page.getByTestId('helper-review-bar')).toBeVisible();
});

test('the Ask sheet shows the first words before the reply ends, and Stop ends it at once (R9)', async ({ page }) => {
  await install(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Look at my songs');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-live')).toHaveText('I will look at your songs.');
  await expect(page.getByTestId('ask-working')).toBeVisible();
  await release(page);
  await expect(page.getByTestId('ask-text')).toHaveText('I will look at your songs. All done.');
  await expect(page.getByTestId('ask-live')).toHaveCount(0);
});

test('Stop in the Ask sheet drops the words that arrived', async ({ page }) => {
  await install(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Look at my songs');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-live')).toBeVisible();
  await page.getByTestId('ask-stop').click();
  await expect(page.getByTestId('ask-live')).toHaveCount(0);
  await expect(page.getByTestId('ask-input')).toBeVisible();
});
