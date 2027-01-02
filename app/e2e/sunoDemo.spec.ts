import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Suno demos on the songwriter's own account (#242, epic #168: R1, R2, R3, R5, R6). A fake Suno in the page answers
// the sign-in and the MCP server; the real sign-in, client and demo store run. The host guard in `fixtures.ts` fails
// the test on any real request.

const NOW = Date.parse('2026-06-01T12:00:00Z');
const song = {
  id: 's1', title: 'Porch Light Waltz',
  sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [{ id: 'l1', text: 'Under the porch light we sway', chords: [] }] } },
  arrangement: [{ id: 'o1', sectionId: 'v' }],
  key: 'G major', bpm: 92, updatedAt: NOW, schemaVersion: 1,
};
const seed = {
  '/vv/songs/s1.json': JSON.stringify(song),
  '/vv/index.json': JSON.stringify([{ id: 's1', title: song.title, updatedAt: NOW, createdAt: NOW }]),
};
interface Call { tool: string; args: Record<string, unknown> }
interface Fake { calls: Call[]; urls: string[]; dropCreate: boolean; state: string }
type G = { __FAKE__: Fake; __VV_E2E_WEB__?: string[]; __VV_E2E_FETCH__: unknown };

async function openApp(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((seed) => {
    if (!localStorage.getItem('verses-and-vinyl:files')) localStorage.setItem('verses-and-vinyl:files', JSON.stringify(seed));
    const g = globalThis as unknown as G;
    const f: Fake = (g.__FAKE__ = { calls: [], urls: [], dropCreate: false, state: 'queued' });
    const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
    g.__VV_E2E_FETCH__ = async (url: string, init: { headers: Record<string, string>; body?: string }) => {
      f.urls.push(url);
      if (url.endsWith('/oauth/register/')) return json({ client_id: 'c1' }, 201);
      if (url.endsWith('/oauth/token/')) return json({ access_token: 'suno-token-1', refresh_token: 'suno-refresh-1', expires_in: 3600 });
      if (url.endsWith('/oauth/revoke_token/')) return json({});
      if (url === 'https://cdn1.suno.ai/take-a.mp3') return new Response(Uint8Array.from({ length: 6000 }, (_, i) => [0x49, 0x44, 0x33][i] ?? i % 251));
      if (url !== 'https://api.suno.com/mcp' || init.headers.Authorization !== 'Bearer suno-token-1') return json({}, 401);
      const m = JSON.parse(init.body!) as { id?: number; method: string; params: { name: string; arguments: Record<string, unknown> } };
      if (m.id === undefined) return new Response(null, { status: 202 });
      if (m.method === 'initialize') return json({ jsonrpc: '2.0', id: m.id, result: {} });
      const { name, arguments: args } = m.params;
      f.calls.push({ tool: name, args });
      const ids = ['take-a', 'take-b'];
      let out: unknown;
      if (name === 'account-usage') out = { suno_account: { credits_remaining: 8218, download_credits_remaining: 58 } };
      if (name === 'audio-create') {
        if (f.dropCreate) {
          f.dropCreate = false;
          throw new TypeError('Network request failed');
        }
        out = { clip_ids: ids };
      }
      if (name === 'audio-wait') {
        await new Promise((r) => setTimeout(r, 100));
        out = { clips: ids.map((id) => ({ id, status: f.state, song_url: `https://suno.com/song/${id}`, metadata: { duration: 125 } })) };
      }
      if (name === 'audio-download') out = args.confirm ? { url: 'https://cdn1.suno.ai/take-a.mp3' } : { status: 'requires_credit' };
      return json({ jsonrpc: '2.0', id: m.id, result: { structuredContent: out } });
    };
  }, seed);
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
}

const fake = (page: Page) => page.evaluate(() => (globalThis as unknown as G).__FAKE__);
const count = async (page: Page, tool: string) => (await fake(page)).calls.filter((c) => c.tool === tool).length;
const setFake = (page: Page, patch: Partial<Fake>) => page.evaluate((p) => void Object.assign((globalThis as unknown as G).__FAKE__, p), patch);
const openLink = (page: Page, url: string) => page.evaluate((u) => void window.dispatchEvent(new CustomEvent('vv-e2e-link', { detail: u })), url);

async function openSettings(page: Page) {
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
}

/** Song demos on, and Suno connected through the browser sign-in. */
async function connect(page: Page) {
  await openSettings(page);
  await page.getByTestId('music-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('suno-connect').click();
  await expect(page.getByTestId('suno-note')).toContainText('Sign in to Suno');
  const url = new URL((await page.evaluate(() => (globalThis as unknown as G).__VV_E2E_WEB__))![0]!);
  await openLink(page, `versesandvinyl-preview://suno?code=one-time&state=${url.searchParams.get('state')}`);
  await expect(page.getByTestId('suno-disconnect')).toBeVisible();
}

async function openSound(page: Page) {
  await page.getByTestId('song-row').click();
  await page.getByTestId('mode-sound').click();
}

test('R1, R3: nothing goes to Suno before Connect; connect, then disconnect; the sign-in is in no file', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await expect(page.getByTestId('suno-connect')).toHaveCount(0);
  await page.getByTestId('settings-back').click();
  expect((await fake(page)).urls).toEqual([]);
  await connect(page);
  await expect(page.getByTestId('suno-note')).toHaveText('Connected to Suno.');
  await expect(page.getByTestId('music-needs-key')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/suno-token|suno-refresh|one-time/);
  await page.getByTestId('suno-disconnect').click();
  await expect(page.getByTestId('suno-next')).toHaveCount(0);
  await expect(page.getByTestId('suno-connect')).toBeVisible();
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await expect(page.getByTestId('demo-card')).toHaveCount(0);
});

// Owner, 2027-01-02: "I logged into Suno, but I couldn't see how to use it after I did that".
test('S13: after the sign-in, one tap opens a song where Make demo with Suno is in view; also from another screen', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.getByTestId('music-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('suno-connect').click();
  await expect(page.getByTestId('suno-note')).toContainText('Sign in to Suno');
  // The songwriter comes back to another screen: Settings opens again, with the next step.
  await page.getByTestId('settings-back').click();
  const url = new URL((await page.evaluate(() => (globalThis as unknown as G).__VV_E2E_WEB__))![0]!);
  await openLink(page, `versesandvinyl-preview://suno?code=one-time&state=${url.searchParams.get('state')}`);
  await expect(page.getByTestId('suno-next')).toContainText('Next: make a song');
  await page.getByTestId('suno-next-song').click();
  await expect(page.getByTestId('sound-panel')).toBeVisible();
  await expect(page.getByTestId('demo-make')).toHaveText('Make demo with Suno');
  await expect(page.getByTestId('demo-make')).toBeInViewport();
  await page.getByTestId('demo-make').click();
  await expect(page.getByTestId('demo-go')).toContainText('credits');
  await expect(page.getByTestId('demo-no-lyrics')).toHaveCount(0);
});

test('R2, R5: cost first; one tap makes one request and two takes; play from Suno; Keep asks before a download', async ({ page }) => {
  await openApp(page);
  await connect(page);
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await expect(page.getByTestId('demo-card')).toContainText('about 10 of your Suno credits. You have 8,218.');
  await page.getByTestId('demo-cancel').click();
  expect(await count(page, 'audio-create')).toBe(0);
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(2);
  await expect(page.getByTestId('demo-row').first()).toContainText('Take 1');
  await expect(page.getByTestId('demo-row').first()).toContainText('Suno is making it');
  const create = (await fake(page)).calls.filter((c) => c.tool === 'audio-create');
  expect(create).toHaveLength(1);
  expect(create[0]!.args).toMatchObject({ title: 'Porch Light Waltz', instrumental: false });
  expect(create[0]!.args.lyrics).toContain('Under the porch light we sway');
  await setFake(page, { state: 'complete' });
  await expect(page.getByTestId('suno-keep')).toHaveCount(2, { timeout: 15_000 });
  await page.getByTestId('demo-play').first().click();
  const played = await page.evaluate(() => (globalThis as unknown as { __VV_E2E_PLAYER__: { action: string; uri?: string }[] }).__VV_E2E_PLAYER__.find((x) => x.action === 'play'));
  expect(played?.uri).toBe('https://api.suno.com/v0/audio/take-a/stream');
  expect(await count(page, 'audio-download')).toBe(0);
  await page.getByTestId('suno-keep').first().click();
  await expect(page.getByTestId('suno-keep-ask')).toContainText('You have 58 left.');
  expect((await fake(page)).calls.filter((c) => c.tool === 'audio-download').map((c) => c.args.confirm)).toEqual([false]);
  await page.getByTestId('suno-keep-confirm').click();
  await expect(page.getByTestId('suno-actions')).toHaveCount(1);
  await expect(page.getByTestId('demo-open')).toHaveCount(1);
  // When the sign-in ends, the takes stay in view.
  await page.getByTestId('back').click();
  await openSettings(page);
  await page.getByTestId('suno-disconnect').click();
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await expect(page.getByTestId('demo-row')).toHaveCount(2);
  await expect(page.getByTestId('demo-hint')).toContainText('Connect Suno in Settings');
  expect((await fake(page)).calls.filter((c) => c.tool === 'audio-download').map((c) => c.args.confirm)).toEqual([false, true]);
});

test('R2, R6: a lost connection says so; Check again sends the same key; the song does not change', async ({ page }) => {
  await openApp(page);
  await connect(page);
  await page.getByTestId('settings-back').click();
  await openSound(page);
  const before = await page.evaluate(() => (JSON.parse(localStorage.getItem('verses-and-vinyl:files')!) as Record<string, string>)['/vv/songs/s1.json']);
  await setFake(page, { dropCreate: true });
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-suno-check')).toBeVisible();
  // Leave the song and come back: still one request, and no way to pay for a second one before the check.
  await page.getByTestId('back').click();
  await openSound(page);
  await expect(page.getByTestId('demo-suno-check')).toBeVisible();
  await expect(page.getByTestId('demo-make')).toHaveCount(0);
  expect(await count(page, 'audio-create')).toBe(1);
  await page.getByTestId('demo-suno-check').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(2);
  await expect(page.getByTestId('demo-suno-check')).toHaveCount(0);
  const [a, b] = (await fake(page)).calls.filter((c) => c.tool === 'audio-create');
  expect(b!.args).toEqual(a!.args);
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('verses-and-vinyl:files')!) as Record<string, string>)['/vv/songs/s1.json'])).toBe(before);
});

test('R10: Suno on the demo card and in Settings at 320, 390 and 1180 wide', async ({ page }) => {
  await openApp(page);
  await connect(page);
  // Everything in the Suno parts that goes past the right edge, so a failure names it.
  const past = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="demo-card"] *, [data-testid="suno-connect-block"] *')]
        .filter((e) => e.getBoundingClientRect().right > window.innerWidth)
        .map((e) => e.textContent?.slice(0, 40)),
    );
  const shot = async (name: string, id: string) => {
    for (const width of [320, 390, 1180]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByTestId(id).first().scrollIntoViewIfNeeded();
      expect.soft(await past(), `${name} at ${width}`).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await shot('suno-settings', 'suno-next');
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await expect(page.getByTestId('demo-card')).toContainText('8,218');
  await shot('suno-cost', 'demo-go');
  await setFake(page, { state: 'complete' });
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('suno-keep')).toHaveCount(2, { timeout: 15_000 });
  await page.getByTestId('suno-keep').first().click();
  await expect(page.getByTestId('suno-keep-ask')).toBeVisible();
  await shot('suno-takes', 'suno-keep-ask');
});
