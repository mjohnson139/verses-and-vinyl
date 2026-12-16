import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// OpenRouter as the second provider (epic #162, #164; rubric R1, R2, R3). The page's OpenRouter calls go to a test
// fetch on `__VV_E2E_FETCH__`, which answers like openrouter.ai: the model list, the key check, and streamed Chat
// Completions. So the real provider code (request, SSE reader, tool-call pieces, error mapping) runs in the page, and
// nothing leaves it. The host guard in `fixtures.ts` fails the test on any request to openrouter.ai or anywhere else.

const NOW = Date.parse('2026-06-01T12:00:00Z');
const OR_KEY = 'sk-or-v1-fake-key-00000000abcd';

function songFile(id: string, title: string) {
  return {
    id,
    title,
    sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [{ id: `${id}l`, text: `${title} line`, chords: [] }] } },
    arrangement: [{ id: 'o1', sectionId: 'v' }],
    key: '',
    bpm: 0,
    updatedAt: NOW,
    schemaVersion: 1,
  };
}
const SONGS = [songFile('s1', 'Paper Planets'), songFile('s2', 'Harbour Song')];
const files = Object.fromEntries([
  ...SONGS.map((s) => [`/vv/songs/${s.id}.json`, JSON.stringify(s)]),
  ['/vv/index.json', JSON.stringify(SONGS.map((s) => ({ id: s.id, title: s.title, updatedAt: s.updatedAt, createdAt: s.updatedAt })))],
]);

const MODELS = {
  data: [
    { id: 'anthropic/claude-sonnet-5.5', name: 'Anthropic: Claude Sonnet 5.5', pricing: { prompt: '0.000002', completion: '0.00001' }, supported_parameters: ['tools', 'tool_choice'] },
    { id: 'openai/gpt-5.6-terra', name: 'OpenAI: GPT-5.6 Terra', pricing: { prompt: '0.000001', completion: '0.000006' }, supported_parameters: ['tools', 'tool_choice'] },
    { id: 'openai/gpt-5.6-terra:batch', name: 'OpenAI: GPT-5.6 Terra (batch)', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'tool_choice'] },
    { id: 'qwen/qwen3.8-flash', name: 'Qwen: Qwen3.8 Flash', pricing: { prompt: '0.00000015', completion: '0.00000047' }, supported_parameters: ['tools', 'tool_choice'] },
  ],
};

/** Each Chat Completions request gets the next reply: SSE chunks, each `[text]` or a tool call `{ name, args }` cut in two. */
type Reply = { text?: string[]; call?: { name: string; args: string }; finish: string };

async function openApp(page: Page, replies: Reply[]) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    ({ seed, models, script }) => {
      if (!localStorage.getItem('verses-and-vinyl:files')) localStorage.setItem('verses-and-vinyl:files', JSON.stringify(seed));
      const g = globalThis as unknown as { __VV_E2E_FETCH__: unknown; __VV_E2E_SENT__: { url: string; auth: string; body: Record<string, unknown> }[] };
      g.__VV_E2E_SENT__ = [];
      let next = 0;
      const sse = (chunks: object[]) => {
        const enc = new TextEncoder();
        const lines = [': OPENROUTER PROCESSING\n\n', ...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), 'data: [DONE]\n\n'];
        let i = 0;
        return new ReadableStream<Uint8Array>({
          async pull(c) {
            await new Promise((r) => setTimeout(r, 15));
            if (i >= lines.length) return c.close();
            c.enqueue(enc.encode(lines[i++]!));
          },
        });
      };
      g.__VV_E2E_FETCH__ = async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
        const auth = init?.headers?.Authorization ?? '';
        const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
        g.__VV_E2E_SENT__.push({ url, auth, body });
        if (url === 'https://openrouter.ai/api/v1/models?supported_parameters=tools') return new Response(JSON.stringify(models), { status: 200 });
        if (url === 'https://openrouter.ai/api/v1/key') return new Response('{}', { status: auth.endsWith('abcd') ? 200 : 401 });
        if (url !== 'https://openrouter.ai/api/v1/chat/completions') return new Response('{}', { status: 404 });
        const reply = script[Math.min(next++, script.length - 1)]!;
        const chunks: object[] = (reply.text ?? []).map((t) => ({ choices: [{ index: 0, delta: { content: t }, finish_reason: null }] }));
        if (reply.call) {
          const half = Math.floor(reply.call.args.length / 2);
          chunks.push({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `call_${next}`, type: 'function', function: { name: reply.call.name, arguments: reply.call.args.slice(0, half) } }] }, finish_reason: null }] });
          chunks.push({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: reply.call.args.slice(half) } }] }, finish_reason: null }] });
        }
        chunks.push({ choices: [{ index: 0, delta: {}, finish_reason: reply.finish }] });
        if (!body.stream) {
          const text = (reply.text ?? []).join('');
          const tool_calls = reply.call ? [{ id: `call_${next}`, type: 'function', function: { name: reply.call.name, arguments: reply.call.args } }] : undefined;
          return new Response(JSON.stringify({ choices: [{ finish_reason: reply.finish, message: { content: text, tool_calls } }] }), { status: 200 });
        }
        return new Response(sse(chunks), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      };
    },
    { seed: files, models: MODELS, script: replies },
  );
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
}

/** Settings: helper on, OpenRouter, a key, and a model from the picker. */
async function chooseOpenRouter(page: Page) {
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await expect(page.getByTestId('provider-anthropic')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('provider-openrouter').click();
  await expect(page.getByTestId('helper-sends')).toContainText('to OpenRouter only when you ask the helper');
  await page.getByTestId('helper-key').fill(OR_KEY);
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-key-tail')).toContainText('abcd');
  // No model yet: the helper stays off.
  await expect(page.getByTestId('model-current')).toHaveText('Pick a model');
  await page.getByTestId('model-picker-open').click();
  await expect(page.getByTestId('model-row')).toHaveCount(3);
  await page.getByTestId('model-search').fill('terra');
  await expect(page.getByTestId('model-row')).toHaveCount(1);
  await page.getByTestId('model-row').click();
  await expect(page.getByTestId('model-picker')).toHaveCount(0);
  await expect(page.getByTestId('model-current')).toHaveText('OpenAI: GPT-5.6 Terra');
}

const sent = (page: Page) => page.evaluate(() => (globalThis as unknown as { __VV_E2E_SENT__: { url: string; auth: string; body: Record<string, unknown> }[] }).__VV_E2E_SENT__);

test('Settings: pick OpenRouter, save a key, test it and pick a model; the helper needs all three (R2)', async ({ page }) => {
  await openApp(page, [{ finish: 'stop', text: ['ok'] }]);
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('provider-openrouter').click();
  await page.getByTestId('helper-key').fill(OR_KEY);
  await page.getByTestId('helper-key-save').click();
  await page.getByTestId('helper-key-test').click();
  await expect(page.getByTestId('helper-note')).toHaveText('Key works.');
  // A key but no model: no AI entry point on My Songs.
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('ask-open')).toHaveCount(0);

  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('model-picker-open').click();
  // Variants such as ":batch" are not in the list.
  await expect(page.getByTestId('model-row')).toHaveCount(3);
  await page.getByTestId('model-search').fill('qwen');
  await page.getByTestId('model-row').click();
  await expect(page.getByTestId('model-current')).toHaveText('Qwen: Qwen3.8 Flash');
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('ask-open')).toBeVisible();

  // Anthropic keeps its own (empty) key; back to OpenRouter, its key and model are still there.
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('provider-anthropic').click();
  await expect(page.getByTestId('helper-key-tail')).toHaveCount(0);
  await expect(page.getByTestId('model-picker-open')).toHaveCount(0);
  await page.getByTestId('provider-openrouter').click();
  await expect(page.getByTestId('helper-key-tail')).toContainText('abcd');

  // The only requests: the model list (no key) and the key check. None to a chat.
  const calls = await sent(page);
  expect(calls.map((c) => c.url)).toEqual(['https://openrouter.ai/api/v1/key', 'https://openrouter.ai/api/v1/models?supported_parameters=tools']);
  expect(calls[1]!.auth).toBe('');

  // After a reload the choice, the key and the model are kept.
  await page.reload();
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await expect(page.getByTestId('provider-openrouter')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('model-current')).toHaveText('qwen/qwen3.8-flash');

});

test('Settings: the key link opens the key page of the picked provider, and hides once a key is saved', async ({ page }) => {
  await openApp(page, [{ finish: 'stop', text: ['ok'] }]);
  // The browser page is not opened in the test: window.open only records the address.
  await page.evaluate(() => {
    const g = globalThis as unknown as { __VV_OPENED__: string[] };
    g.__VV_OPENED__ = [];
    window.open = ((url?: string | URL) => {
      g.__VV_OPENED__.push(String(url));
      return null;
    }) as typeof window.open;
  });
  const opened = () => page.evaluate(() => (globalThis as unknown as { __VV_OPENED__: string[] }).__VV_OPENED__);
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await expect(page.getByTestId('helper-key-get')).toHaveText('Get an Anthropic key');
  await page.getByTestId('provider-openrouter').click();
  await expect(page.getByTestId('helper-key-get')).toHaveText('Get an OpenRouter key');
  await page.getByTestId('helper-key-get').click();
  await expect.poll(opened).toEqual(['https://openrouter.ai/settings/keys']);
  await page.getByTestId('helper-key').fill(OR_KEY);
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-key-tail')).toBeVisible();
  await expect(page.getByTestId('helper-key-get')).toHaveCount(0);
});

test('the song chat streams through OpenRouter with the picked model (R1, R3)', async ({ page }) => {
  const draft = JSON.stringify({ summary: 'Here is a first verse about the drive home.', song: { title: 'Drive Home', sections: [{ ref: 'n1', kind: 'verse', name: 'Verse 1', lines: ['The road is long'] }], arrangement: ['n1'] } });
  await openApp(page, [{ text: [draft.slice(0, 30), draft.slice(30, 60), draft.slice(60)], finish: 'stop' }]);
  await chooseOpenRouter(page);
  await page.getByTestId('settings-back').click();
  await page.getByTestId('new-song').click();
  await page.getByTestId('helper-button').click();
  await page.getByTestId('helper-ask').fill('a song about the drive home');
  await page.getByTestId('helper-send').click();
  await expect(page.getByTestId('helper-review-bar')).toBeVisible();

  const chat = (await sent(page)).filter((c) => c.url.endsWith('/chat/completions'));
  expect(chat).toHaveLength(1);
  expect(chat[0]!.auth).toBe(`Bearer ${OR_KEY}`);
  expect(chat[0]!.body).toMatchObject({ model: 'openai/gpt-5.6-terra', stream: true });
});

test('an Ask runs a streamed tool call from OpenRouter, and nothing changes before Apply (R1, R4)', async ({ page }) => {
  await openApp(page, [
    { text: ['Renaming it.'], call: { name: 'renameSong', args: JSON.stringify({ songId: 's1', title: 'Paper Moons' }) }, finish: 'tool_calls' },
    { text: ['I will rename it.'], finish: 'stop' },
  ]);
  await chooseOpenRouter(page);
  await page.getByTestId('settings-back').click();
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Rename Paper Planets to Paper Moons');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await expect(page.getByTestId('song-row').filter({ hasText: 'Paper Planets' })).toHaveCount(1);
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('song-row').filter({ hasText: 'Paper Moons' })).toHaveCount(1);

  // The second request carries the tool result back in the OpenAI shape.
  const chat = (await sent(page)).filter((c) => c.url.endsWith('/chat/completions'));
  expect(chat).toHaveLength(2);
  const messages = chat[1]!.body.messages as { role: string; tool_call_id?: string }[];
  expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool']);
  expect(chat[1]!.body.tool_choice).toBe('auto');
});

test('a new song on chords from OpenRouter keeps its chords after Apply and after the app opens again', async ({ page }) => {
  const lines = ['G', 'C', 'Em', 'D'].map((symbol) => ({ text: '', chords: [{ symbol }] }));
  const args = { title: 'G C Em D', key: 'G major', bpm: 100, sound: 'Warm, easy pop-folk', sections: [{ kind: 'verse', lines }, { kind: 'chorus', lines }] };
  await openApp(page, [
    { call: { name: 'newSong', args: JSON.stringify(args) }, finish: 'tool_calls' },
    { text: ['I proposed a new song.'], finish: 'stop' },
  ]);
  await chooseOpenRouter(page);
  await page.getByTestId('settings-back').click();
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Start a song on G C Em D');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  const all = ['G', 'C', 'Em', 'D', 'G', 'C', 'Em', 'D'];
  // Lyrics mode: the chords show over the empty lines.
  await expect(page.getByTestId('chord-pill')).toHaveText(all);
  await page.getByTestId('mode-chords').click();
  await expect(page.getByTestId('chord-pill')).toHaveText(all);
  await page.reload();
  await page.getByTestId('song-row').filter({ hasText: 'G C Em D' }).click();
  await page.getByTestId('mode-chords').click();
  await expect(page.getByTestId('chord-pill')).toHaveText(all);
});

test('a tool call with bad JSON is dropped, and nothing changes (R4)', async ({ page }) => {
  await openApp(page, [
    { call: { name: 'renameSong', args: '{"songId":"s1","title":' }, finish: 'tool_calls' },
    { text: ['Done.'], finish: 'stop' },
  ]);
  await chooseOpenRouter(page);
  await page.getByTestId('settings-back').click();
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Rename things');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-dropped')).toHaveText('1 change could not be made');
  await expect(page.getByTestId('ask-row')).toHaveCount(0);
  await expect(page.getByTestId('song-row').filter({ hasText: 'Paper Planets' })).toHaveCount(1);
});
