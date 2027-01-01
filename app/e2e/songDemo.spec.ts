import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Song demos with Lyria through OpenRouter (#183, epic #168: R1, R2, R5, R6). The page's OpenRouter calls go to a
// test fetch on `__VV_E2E_FETCH__`, which streams fake MP3 bytes like openrouter.ai does for Lyria. The real request,
// stream reader and demo store run in the page; the host guard in `fixtures.ts` fails the test on any real request.

const OR_KEY = 'sk-or-v1-fake-key-00000000abcd';
const NOW = Date.parse('2026-06-01T12:00:00Z');
const song = {
  id: 's1',
  title: 'Porch Light Waltz',
  sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [{ id: 'l1', text: 'Under the porch light we sway', chords: [] }] } },
  arrangement: [{ id: 'o1', sectionId: 'v' }],
  key: 'G major',
  bpm: 92,
  updatedAt: NOW,
  schemaVersion: 1,
};
const seed = {
  '/vv/songs/s1.json': JSON.stringify(song),
  '/vv/index.json': JSON.stringify([{ id: 's1', title: song.title, updatedAt: NOW, createdAt: NOW }]),
};

/** `mode`: 'ok' streams audio; 'credits' answers 402; 'hang' waits until the request is stopped. */
async function openApp(page: Page, mode: 'ok' | 'credits' | 'hang' = 'ok') {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    ({ seed, mode }) => {
      if (!localStorage.getItem('verses-and-vinyl:files')) localStorage.setItem('verses-and-vinyl:files', JSON.stringify(seed));
      const g = globalThis as unknown as { __VV_E2E_FETCH__: unknown; __VV_E2E_SENT__: { url: string; auth: string; body: Record<string, unknown> }[] };
      g.__VV_E2E_SENT__ = [];
      g.__VV_E2E_FETCH__ = async (url: string, init?: { headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => {
        const auth = init?.headers?.Authorization ?? '';
        const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
        g.__VV_E2E_SENT__.push({ url, auth, body });
        if (url !== 'https://openrouter.ai/api/v1/chat/completions') return new Response('{}', { status: url.endsWith('/key') ? 200 : 404 });
        if (mode === 'credits') return new Response(JSON.stringify({ error: { message: 'Insufficient credits' } }), { status: 402 });
        if (mode === 'hang')
          return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
        const bytes = Array.from({ length: 6000 }, (_, i) => (i < 3 ? [0x49, 0x44, 0x33][i]! : i % 251));
        const b64 = (a: number[]) => btoa(String.fromCharCode(...a));
        const pieces = [bytes.slice(0, 2000), bytes.slice(2000, 4000), bytes.slice(4000)];
        const lines = [
          ': OPENROUTER PROCESSING\n\n',
          ...pieces.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { audio: { data: b64(p) } } }] })}\n\n`),
          `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`,
          'data: [DONE]\n\n',
        ];
        const enc = new TextEncoder();
        let i = 0;
        return new Response(
          new ReadableStream<Uint8Array>({
            async pull(c) {
              await new Promise((r) => setTimeout(r, 15));
              if (i >= lines.length) return c.close();
              c.enqueue(enc.encode(lines[i++]!));
            },
          }),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      };
    },
    { seed, mode },
  );
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
}

const sent = (page: Page) => page.evaluate(() => (globalThis as unknown as { __VV_E2E_SENT__: { url: string; auth: string; body: Record<string, unknown> }[] }).__VV_E2E_SENT__);

async function settings(page: Page) {
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
}

/** Song demos on, and an OpenRouter key saved through the helper. */
async function turnOnDemos(page: Page) {
  await settings(page);
  await page.getByTestId('music-switch').getByRole('switch').click({ force: true });
  await expect(page.getByTestId('music-needs-key')).toBeVisible();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('provider-openrouter').click();
  await page.getByTestId('helper-key').fill(OR_KEY);
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('music-needs-key')).toHaveCount(0);
  await page.getByTestId('settings-back').click();
}

async function openSound(page: Page) {
  await page.getByTestId('song-row').click();
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('sound-panel')).toBeVisible();
}

test('R1: no demo card with Song demos off, or on without an OpenRouter key; no request', async ({ page }) => {
  await openApp(page);
  await openSound(page);
  await expect(page.getByTestId('demo-card')).toHaveCount(0);
  await page.getByTestId('back').click();
  await settings(page);
  await page.getByTestId('music-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await expect(page.getByTestId('demo-card')).toHaveCount(0);
  expect(await sent(page)).toEqual([]);
});

test('R1, R3 (#186): the OpenRouter key saves in Song demos with the helper off; Remove key hides the demo card', async ({ page }) => {
  await openApp(page);
  await settings(page);
  await page.getByTestId('music-switch').getByRole('switch').click({ force: true });
  await expect(page.getByTestId('music-needs-key')).toBeVisible();
  await page.getByTestId('music-key').fill(OR_KEY);
  await page.getByTestId('music-key-save').click();
  await expect(page.getByTestId('music-key-note')).toHaveText('Key saved');
  await expect(page.getByTestId('music-key-tail')).toHaveText('••••••••abcd');
  await expect(page.getByTestId('music-needs-key')).toHaveCount(0);
  await expect(page.getByTestId('helper-switch').getByRole('switch')).not.toBeChecked();
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await expect(page.getByTestId('demo-card')).toBeVisible();
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  expect((await sent(page)).map((c) => c.auth)).toEqual([`Bearer ${OR_KEY}`]);
  // The key is in no file the app writes (settings, songs, demo records).
  const files = await page.evaluate(() => localStorage.getItem('verses-and-vinyl:files') ?? '');
  expect(files).not.toContain(OR_KEY);
  await page.getByTestId('back').click();
  await settings(page);
  await page.getByTestId('music-key-remove').click();
  await expect(page.getByTestId('music-key-note')).toHaveText('Key removed');
  await expect(page.getByTestId('music-needs-key')).toBeVisible();
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await expect(page.getByTestId('demo-card')).toHaveCount(0);
});

test('R2, R5: Cancel at the cost step sends nothing; one confirmed tap sends one Lyria request and keeps the demo', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await expect(page.getByTestId('demo-confirm')).toContainText('$0.08');
  await page.getByTestId('demo-cancel').click();
  expect(await sent(page)).toEqual([]);

  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  await expect(page.getByTestId('demo-note')).toHaveText('Demo ready.');
  await expect(page.getByTestId('demo-row')).toContainText('Lyria 3 Pro · 6 KB');

  const calls = await sent(page);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
  expect(calls[0]!.auth).toBe(`Bearer ${OR_KEY}`);
  expect(calls[0]!.body).toMatchObject({ model: 'google/lyria-3-pro-preview', modalities: ['audio', 'text'], stream: true });
  const prompt = (calls[0]!.body.messages as { content: string }[])[0]!.content;
  expect(prompt).toContain('[Verse 1]\nUnder the porch light we sway');
  expect(prompt).toContain('Tempo: 92 BPM.');
  expect(prompt).toContain('Key: G major.');

  await page.getByTestId('demo-open').click();
  const opened = await page.evaluate(() => (globalThis as unknown as { __VV_E2E_OPENED__: { file: string; bytes: number }[] }).__VV_E2E_OPENED__);
  expect(opened).toHaveLength(1);
  expect(opened[0]!.bytes).toBe(6000);
  // Delete asks first; Keep keeps the demo (owner, 2026-12-16).
  await page.getByTestId('demo-delete').click();
  await expect(page.getByTestId('demo-delete-ask')).toContainText('Delete this demo? You cannot get it back.');
  await page.getByTestId('demo-delete-keep').click();
  await expect(page.getByTestId('demo-delete-ask')).toHaveCount(0);
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  await page.getByTestId('demo-delete').click();
  await page.getByTestId('demo-delete-confirm').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(0);
});

test('the model picked in Settings is the one sent', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await settings(page);
  await page.getByTestId('music-model-google/lyria-4').click();
  await expect(page.getByTestId('music-model-google/lyria-4')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await expect(page.getByTestId('demo-confirm')).toContainText('Lyria 4');
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  expect((await sent(page))[0]!.body.model).toBe('google/lyria-4');
});

test('R5: the model is picked on the demo card, with its price, before anything is sent; the pick is kept', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  await page.getByTestId('demo-make').click();
  for (const id of ['google/lyria-3-pro-preview', 'google/lyria-4', 'google/lyria-3-clip-preview']) await expect(page.getByTestId(`demo-model-${id}`)).toBeVisible();
  await expect(page.getByTestId('demo-model-google/lyria-3-pro-preview')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('demo-model-google/lyria-4').click();
  await expect(page.getByTestId('demo-model-google/lyria-4')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('demo-confirm')).toContainText('Make a demo with Lyria 4 (the newest, a full song)? It costs about $0.10');
  await expect(page.getByTestId('demo-go')).toHaveText('Make it · $0.10');
  expect(await sent(page)).toEqual([]);
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  expect((await sent(page)).map((c) => c.body.model)).toEqual(['google/lyria-4']);
  await page.getByTestId('back').click();
  await settings(page);
  await expect(page.getByTestId('music-model-google/lyria-4')).toHaveAttribute('aria-checked', 'true');
});

test('R6: no credits gives a clear note and no demo', async ({ page }) => {
  await openApp(page, 'credits');
  await turnOnDemos(page);
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-note')).toContainText('no credits left');
  await expect(page.getByTestId('demo-row')).toHaveCount(0);
  expect(await sent(page)).toHaveLength(1);
});

test('R6: Stop ends the request and saves nothing', async ({ page }) => {
  await openApp(page, 'hang');
  await turnOnDemos(page);
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-making')).toBeVisible();
  await page.getByTestId('demo-stop').click();
  await expect(page.getByTestId('demo-note')).toHaveText('Stopped. Nothing was saved. OpenRouter may still charge for it.');
  await expect(page.getByTestId('demo-row')).toHaveCount(0);
});

const played = (page: Page) => page.evaluate(() => (globalThis as unknown as { __VV_E2E_PLAYER__?: { action: string; id?: string; seconds?: number }[] }).__VV_E2E_PLAYER__ ?? []);

test('R12: play, pause and seek a demo in the app; one at a time; stops when the song closes; no request', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  for (let n = 1; n <= 2; n++) {
    await page.getByTestId('demo-make').click();
    await page.getByTestId('demo-go').click();
    await expect(page.getByTestId('demo-row')).toHaveCount(n);
  }
  expect(await sent(page)).toHaveLength(2);
  const rows = page.getByTestId('demo-row');
  await expect(page.getByTestId('demo-bar')).toHaveCount(0);

  await rows.nth(0).getByTestId('demo-play').click();
  await expect(rows.nth(0).getByTestId('demo-play')).toHaveAttribute('aria-label', /^Pause the demo/);
  await expect(rows.nth(0).getByTestId('demo-time')).toHaveText(/^0:0[1-9] \/ 2:00$/);
  await rows.nth(0).getByTestId('demo-play').click();
  await expect(rows.nth(0).getByTestId('demo-play')).toHaveAttribute('aria-label', /^Play the demo/);

  const bar = rows.nth(0).getByTestId('demo-bar');
  const box = (await bar.boundingBox())!;
  await bar.click({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(rows.nth(0).getByTestId('demo-time')).toHaveText(/^(0:59|1:00) \/ 2:00$/);

  // Another demo takes over: one player, one bar.
  await rows.nth(1).getByTestId('demo-play').click();
  await expect(page.getByTestId('demo-bar')).toHaveCount(1);
  await expect(rows.nth(1).getByTestId('demo-bar')).toBeVisible();
  await expect(rows.nth(0).getByTestId('demo-play')).toHaveAttribute('aria-label', /^Play the demo/);

  // Deleting the demo that plays stops it.
  await rows.nth(1).getByTestId('demo-delete').click();
  await rows.nth(1).getByTestId('demo-delete-confirm').click();
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  await expect(page.getByTestId('demo-bar')).toHaveCount(0);

  await page.getByTestId('demo-row').getByTestId('demo-play').click();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('library')).toBeVisible();

  const actions = (await played(page)).map((a) => a.action);
  expect(actions).toEqual(['play', 'pause', 'seek', 'play', 'stop', 'play', 'release']);
  expect((await played(page))[2]!.seconds).toBeCloseTo(60, 0);
  expect(await sent(page)).toHaveLength(2);
});

// The Demos library (#185): D2, D3 and R1. Grouping and order (D1) are unit tests in demoLibrary.test.ts.
const shotDir = process.env.DEMOS_SHOTS;
const shot = async (page: Page, name: string) => {
  if (shotDir) await page.screenshot({ path: `${shotDir}/${name}.png` });
};

async function makeDemo(page: Page) {
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-note')).toHaveText('Demo ready.');
}

test('D2, D3: a demo marks its song; the Demos screen groups it by song, plays it, opens the song, and Back returns to Demos', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  // No demos yet: no row and no mark, but the menu has Demos, with an empty screen.
  await expect(page.getByTestId('demos-row')).toHaveCount(0);
  await expect(page.getByTestId('demo-mark')).toHaveCount(0);
  await page.getByTestId('menu').click();
  await page.getByTestId('demos-menu').click();
  await expect(page.getByTestId('demos-empty')).toBeVisible();
  await shot(page, 'demos-empty-390');
  await page.getByTestId('back').click();

  await openSound(page);
  await makeDemo(page);
  await makeDemo(page);
  await page.getByTestId('back').click();
  await expect(page.getByTestId('demo-mark')).toHaveText('2');
  await expect(page.getByTestId('demos-row')).toContainText('2 demos of 1 song');
  await shot(page, 'my-songs-390');

  await page.getByTestId('demos-row').click();
  await expect(page.getByTestId('demos-screen')).toBeVisible();
  await expect(page.getByTestId('demos-group')).toHaveCount(1);
  await expect(page.getByTestId('demos-group-title')).toHaveText('Porch Light Waltz');
  await expect(page.getByTestId('demos-sub')).toHaveText('2 demos of 1 song');
  await expect(page.getByTestId('demos-screen').getByTestId('demo-row')).toHaveCount(2);
  await page.getByTestId('demos-screen').getByTestId('demo-play').first().click();
  await expect(page.getByTestId('demos-screen').getByTestId('demo-bar')).toBeVisible();
  await page.getByTestId('demos-screen').getByTestId('demo-delete').nth(1).click();
  await shot(page, 'demos-delete-ask-390');
  await page.getByTestId('demo-delete-keep').click();
  expect((await played(page)).map((p) => p.action)).toContain('play');
  await shot(page, 'demos-390');

  await page.getByTestId('demos-open-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  // Back says where it goes (owner, 2026-12-16).
  await expect(page.getByTestId('back')).toHaveText('Demos');
  await expect(page.getByTestId('back')).toHaveAccessibleName('Back to Demos');
  await page.getByTestId('back').click();
  await expect(page.getByTestId('demos-screen')).toBeVisible();

  // Delete both on the Demos screen: the group, the row and the mark go, with no restart.
  await page.getByTestId('demos-screen').getByTestId('demo-delete').first().click();
  await page.getByTestId('demos-screen').getByTestId('demo-delete-confirm').click();
  await expect(page.getByTestId('demos-group')).toContainText('1 demo');
  await page.getByTestId('demos-screen').getByTestId('demo-delete').first().click();
  await page.getByTestId('demos-screen').getByTestId('demo-delete-confirm').click();
  await expect(page.getByTestId('demos-empty')).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('demos-row')).toHaveCount(0);
  await expect(page.getByTestId('demo-mark')).toHaveCount(0);
  expect(await sent(page)).toHaveLength(2);
});

test('R1: with Song demos off, the demos stay on the device but no Demos row, menu item or mark shows', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  await makeDemo(page);
  await page.getByTestId('back').click();
  await expect(page.getByTestId('demo-mark')).toHaveCount(1);
  await settings(page);
  await page.getByTestId('music-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('demos-row')).toHaveCount(0);
  await expect(page.getByTestId('demo-mark')).toHaveCount(0);
  await page.getByTestId('menu').click();
  await expect(page.getByTestId('demos-menu')).toHaveCount(0);
});

test('R10: the Demos screen at 320 and 1180 wide', async ({ page }) => {
  test.skip(!shotDir, 'Screenshots for the PR only');
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  await makeDemo(page);
  await page.getByTestId('back').click();
  for (const [w, h] of [[320, 568], [1180, 820]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.getByTestId('demos-row').click();
    await page.getByTestId('demos-screen').getByTestId('demo-play').first().click();
    await shot(page, `demos-${w}`);
    await page.getByTestId('back').click();
    await shot(page, `my-songs-${w}`);
  }
});

// Sound settings with each demo (#208, epic #207: R4). A record from before #208 has no snapshot and shows no line.
test('R4: each new demo row shows the key and tempo that made it; an old demo shows nothing extra', async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as unknown as { __VV_E2E_DEMOS__: unknown }).__VV_E2E_DEMOS__ = {
      s1: [{ record: { id: 'old', songId: 's1', at: Date.parse('2026-05-01T12:00:00Z'), model: 'google/lyria-3-pro-preview', file: 'old.mp3', mime: 'audio/mpeg', bytes: 4000 }, bytes: 4000 }],
    };
  });
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  const rows = page.getByTestId('demo-card').getByTestId('demo-row');
  await expect(rows).toHaveCount(1);
  await expect(rows.getByTestId('demo-sound')).toHaveCount(0);

  await makeDemo(page);
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByTestId('demo-sound')).toHaveText('G\u00a0major · 92\u00a0bpm');

  // A new tempo and sound, then another demo: each row keeps its own settings.
  await page.getByTestId('sound-bpm').fill('72');
  await makeDemo(page);
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).getByTestId('demo-sound')).toHaveText('G\u00a0major · 72\u00a0bpm');
  await expect(rows.nth(1).getByTestId('demo-sound')).toHaveText('G\u00a0major · 92\u00a0bpm');
  await expect(rows.nth(2).getByTestId('demo-sound')).toHaveCount(0);
  await expect(rows.nth(2)).toContainText('Lyria 3 Pro · 4 KB');
  await shot(page, 'sound-rows-390');

  // The Demos library shows the same lines.
  await page.getByTestId('back').click();
  await page.getByTestId('demos-row').click();
  const lib = page.getByTestId('demos-screen').getByTestId('demo-row');
  await expect(lib).toHaveCount(3);
  await expect(lib.nth(0).getByTestId('demo-sound')).toHaveText('G\u00a0major · 72\u00a0bpm');
  await expect(lib.nth(1).getByTestId('demo-sound')).toHaveText('G\u00a0major · 92\u00a0bpm');
  await expect(lib.nth(2).getByTestId('demo-sound')).toHaveCount(0);
  await shot(page, 'sound-library-390');
  for (const width of [320, 1180]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 820 });
    await expect(lib.nth(0).getByTestId('demo-sound')).toBeVisible();
    await shot(page, `sound-library-${width}`);
  }
});

test('#229 R12, R2, R5: the free Test sample makes and keeps a demo with no request', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await expect(page.getByTestId('demo-model-test/sample')).toContainText('Free');
  await page.getByTestId('demo-model-test/sample').click();
  await expect(page.getByTestId('demo-confirm')).toContainText('Make a free test demo?');
  await expect(page.getByTestId('demo-go')).toHaveText('Make it · Free');
  await page.getByTestId('demo-go').click();
  await expect(page.getByTestId('demo-making')).toContainText('Making the test demo.');
  await expect(page.getByTestId('demo-note')).toHaveText('Demo ready.');
  await expect(page.getByTestId('demo-row')).toHaveCount(1);
  await expect(page.getByTestId('demo-row')).toContainText('Test sample');
  expect(await sent(page)).toEqual([]);
  await page.getByTestId('demo-play').click();
  await expect(page.getByTestId('demo-play')).toHaveAttribute('aria-label', /^Pause the demo/);
});

test('#229 R6: Stop during a test demo saves nothing', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await settings(page);
  await page.getByTestId('music-model-test/sample').click();
  await page.getByTestId('settings-back').click();
  await openSound(page);
  await page.getByTestId('demo-make').click();
  await page.getByTestId('demo-go').click();
  await page.getByTestId('demo-stop').click();
  await expect(page.getByTestId('demo-note')).toHaveText('Stopped. Nothing was saved.');
  await expect(page.getByTestId('demo-row')).toHaveCount(0);
  expect(await sent(page)).toEqual([]);
});

test('#229 R10: the Test sample on the demo card at 320, 390 and 1180 wide', async ({ page }) => {
  test.skip(!shotDir, 'Screenshots for the PR only');
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  for (const [w, h] of [[320, 568], [390, 844], [1180, 820]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.getByTestId('demo-make').click();
    await page.getByTestId('demo-model-test/sample').click();
    await page.getByTestId('demo-confirm').scrollIntoViewIfNeeded();
    await shot(page, `test-confirm-${w}`);
    await page.getByTestId('demo-go').click();
    await expect(page.getByTestId('demo-note')).toHaveText('Demo ready.');
    await page.getByTestId('demo-row').first().scrollIntoViewIfNeeded();
    await shot(page, `test-ready-${w}`);
  }
});

// What changed between demos (#209, epic #207: R5, R6).
test('R5, R6: changed settings are marked against the demo before; a tap shows every sound setting of a demo', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  const rows = page.getByTestId('demo-card').getByTestId('demo-row');
  await makeDemo(page);
  await page.getByTestId('sound-bpm').fill('72');
  await makeDemo(page);
  await page.getByTestId('sound-input').fill('dusty soul, tape hiss');
  await makeDemo(page);
  await expect(rows).toHaveCount(3);

  // Newest: only the sound changed. Middle: only the tempo. Oldest: nothing to compare with.
  await expect(rows.nth(0).getByTestId('demo-sound')).toHaveText('G\u00a0major · 72\u00a0bpm · New\u00a0sound');
  await expect(rows.nth(0).getByTestId('demo-changed')).toHaveText(['New\u00a0sound']);
  await expect(rows.nth(1).getByTestId('demo-changed')).toHaveText(['72\u00a0bpm']);
  await expect(rows.nth(2).getByTestId('demo-changed')).toHaveCount(0);

  // A tap shows the settings; the sound is the one typed, marked as changed. A second tap hides them.
  await rows.nth(0).getByTestId('demo-info').click();
  await expect(rows.nth(0).getByTestId('demo-details')).toBeVisible();
  await expect(rows.nth(0).getByTestId('demo-detail-sound')).toHaveText('Sound: dusty soul, tape hiss · changed');
  await expect(rows.nth(0).getByTestId('demo-detail-bpm')).toHaveText('Tempo: 72\u00a0bpm');
  await rows.nth(2).getByTestId('demo-info').click();
  await expect(rows.nth(2).getByTestId('demo-detail-sound')).toHaveText('Sound: None typed. The app made one from the song.');
  await shot(page, 'changes-390');
  await rows.nth(0).getByTestId('demo-info').click();
  await expect(rows.nth(0).getByTestId('demo-details')).toHaveCount(0);

  // The Demos library marks the same changes.
  await page.getByTestId('back').click();
  await page.getByTestId('demos-row').click();
  const lib = page.getByTestId('demos-screen').getByTestId('demo-row');
  await expect(lib.nth(0).getByTestId('demo-changed')).toHaveText(['New\u00a0sound']);
  await expect(lib.nth(1).getByTestId('demo-changed')).toHaveText(['72\u00a0bpm']);
  await lib.nth(0).getByTestId('demo-info').click();
  await expect(lib.nth(0).getByTestId('demo-detail-sound')).toContainText('dusty soul, tape hiss');
  await shot(page, 'changes-library-390');
  for (const width of [320, 1180]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 820 });
    await shot(page, `changes-library-${width}`);
  }

  // Every setting changed (1180 wide: the narrow Demos column and the song side by side): all five marks show, none is cut.
  await page.getByTestId('demos-open-song').click();
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('sound-bpm').fill('120');
  await page.getByTestId('sound-input').fill('bright pop');
  await page.getByTestId('sound-instrumental').click();
  await page.getByTestId('key-tag').click();
  await page.getByTestId('key-option-D minor').click();
  await page.getByTestId('details-done').click();
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').first().fill('cello');
  await makeDemo(page);
  const all = page.getByTestId('demo-card').getByTestId('demo-row').first().getByTestId('demo-changed');
  await expect(all).toHaveText(['D\u00a0minor', '120\u00a0bpm', 'New\u00a0sound', 'New\u00a0band', 'Instrumental']);
  for (let i = 0; i < 5; i++) await expect(all.nth(i)).toBeInViewport();
  await page.getByTestId('demo-card').getByTestId('demo-row').first().scrollIntoViewIfNeeded();
  await shot(page, 'changes-all-1180');
});

// Use a demo's settings again (#210, epic #207: R7).
test('R7: Use these settings puts a demo\'s settings into the song; one Undo puts the old ones back', async ({ page }) => {
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  const rows = page.getByTestId('demo-card').getByTestId('demo-row');
  await makeDemo(page);
  await page.getByTestId('sound-bpm').fill('72');
  await page.getByTestId('sound-input').fill('dusty soul, tape hiss');
  await makeDemo(page);
  await expect(page.getByTestId('bpm-tag')).toHaveText('72 bpm');

  // The newest demo has the song's settings now: no button.
  await rows.nth(0).getByTestId('demo-info').click();
  await expect(rows.nth(0).getByTestId('demo-use')).toHaveCount(0);
  await expect(rows.nth(0).getByTestId('demo-use-same')).toHaveText('The song has these settings now.');
  await rows.nth(0).getByTestId('demo-info').click();

  // The older demo: its tempo and sound go back into the song.
  await rows.nth(1).getByTestId('demo-info').click();
  await shot(page, 'use-390');
  await rows.nth(1).getByTestId('demo-use').click();
  await expect(page.getByTestId('bpm-tag')).toHaveText('92 bpm');
  await expect(page.getByTestId('sound-input')).toHaveValue('');
  await expect(page.getByTestId('demo-note')).toContainText('To go back, tap Undo.');
  await expect(rows.nth(1).getByTestId('demo-use-same')).toBeVisible();
  await shot(page, 'used-390');

  // One Undo puts both back.
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('bpm-tag')).toHaveText('72 bpm');
  await expect(page.getByTestId('sound-input')).toHaveValue('dusty soul, tape hiss');
  expect(await sent(page)).toHaveLength(2);

  // The Demos library has no button: the song is not open there.
  await page.getByTestId('back').click();
  await page.getByTestId('demos-row').click();
  const lib = page.getByTestId('demos-screen').getByTestId('demo-row');
  await lib.nth(1).getByTestId('demo-info').click();
  await expect(lib.nth(1).getByTestId('demo-details')).toBeVisible();
  await expect(page.getByTestId('demos-screen').getByTestId('demo-use')).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByTestId('demos-open-song').click();
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('demo-card').getByTestId('demo-row').nth(1).getByTestId('demo-info').click();
  await page.getByTestId('demo-card').getByTestId('demo-use').scrollIntoViewIfNeeded();
  await shot(page, 'use-320');
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.getByTestId('demo-card').getByTestId('demo-use')).toBeVisible();
  await shot(page, 'use-1180');
});

test('#216 R6: a demo keeps a copy of its band; Use these settings picks the band again', async ({ page }) => {
  const band = { id: 'b1', name: 'Night Bus', players: [{ name: 'Nava', instrument: 'cello', qualities: 'warm' }], createdAt: NOW, updatedAt: NOW, schemaVersion: 1 };
  await page.addInitScript(
    ({ band, song, NOW }) => {
      if (localStorage.getItem('verses-and-vinyl:files')) return;
      localStorage.setItem(
        'verses-and-vinyl:files',
        JSON.stringify({
          '/vv/songs/s1.json': JSON.stringify({ ...song, bandId: 'b1' }),
          '/vv/index.json': JSON.stringify([{ id: 's1', title: song.title, updatedAt: NOW, createdAt: NOW, bandId: 'b1' }]),
          '/vv/bands/b1.json': JSON.stringify(band),
        }),
      );
    },
    { band, song, NOW },
  );
  await openApp(page);
  await turnOnDemos(page);
  await openSound(page);
  await expect(page.getByTestId('band-name')).toHaveText('Night Bus');
  const rows = page.getByTestId('demo-card').getByTestId('demo-row');
  await makeDemo(page);
  await expect(rows.first().getByTestId('demo-sound')).toHaveText('G\u00a0major · 92\u00a0bpm · Night\u00a0Bus');
  await rows.first().getByTestId('demo-info').click();
  await expect(rows.first().getByTestId('demo-detail-instruments')).toHaveText('Band: Night Bus: cello (warm)');

  // The song leaves the band: the demo still names it, and Use these settings picks it again.
  await page.getByTestId('band-change').click();
  await page.getByTestId('band-own').click();
  await expect(page.getByTestId('band-name')).toHaveCount(0);
  await rows.first().getByTestId('demo-use').click();
  await expect(page.getByTestId('band-name')).toHaveText('Night Bus');
  await expect(page.getByTestId('player-row')).toHaveCount(1);
});

