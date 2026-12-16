import { describe, expect, it } from 'vitest';
import { createMemoryKeyStore } from '../keyStore';
import { mapOpenRouterStatus, openRouterProvider, orMessages, parseArguments } from '../openRouterProvider';
import { filterModels, pickerModels, testOpenRouterKey } from '../openRouter';

const KEY = 'sk-or-v1-secret-000000abcd';
const MODEL = 'openai/gpt-5.6-terra';

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** A fetch that answers with a JSON body, or an SSE stream made of `events` (each a chunk object or a raw line). */
function scripted(answer: { status?: number; json?: unknown; events?: (object | string)[]; breakAfter?: number }) {
  const sent: Sent[] = [];
  const f = async (url: string, init: { headers: Record<string, string>; body?: string; signal?: AbortSignal }) => {
    sent.push({ url, headers: init.headers, body: JSON.parse(init.body ?? '{}') as Record<string, unknown> });
    const status = answer.status ?? 200;
    if (!answer.events) return new Response(JSON.stringify(answer.json ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
    const enc = new TextEncoder();
    const lines = answer.events.map((e) => (typeof e === 'string' ? `${e}\n\n` : `data: ${JSON.stringify(e)}\n\n`));
    // One line for each read; after `breakAfter` lines the connection breaks.
    let i = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (answer.breakAfter !== undefined && i >= answer.breakAfter) return c.error(new Error('connection lost'));
        if (i >= lines.length) return c.close();
        c.enqueue(enc.encode(lines[i++]!));
      },
    });
    return new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } });
  };
  return { f, sent };
}

async function provider(answer: Parameters<typeof scripted>[0], model: string | null = MODEL) {
  const keys = createMemoryKeyStore();
  await keys.set('openrouter', KEY);
  const s = scripted(answer);
  return { p: openRouterProvider(keys, () => model, s.f as never), sent: s.sent };
}

const delta = (d: object, finish: string | null = null) => ({ choices: [{ index: 0, delta: d, finish_reason: finish }] });

describe('the OpenRouter provider (epic #162 R1)', () => {
  it('sends the chat to openrouter.ai with the key, the model and no app headers', async () => {
    const { p, sent } = await provider({ json: { choices: [{ finish_reason: 'stop', message: { content: 'A verse.' } }] } });
    const r = await p.send({ system: 'Be kind.', messages: [{ role: 'user', content: 'Hi' }] });
    expect(r).toEqual({ ok: true, text: 'A verse.' });
    expect(sent[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(sent[0]!.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(Object.keys(sent[0]!.headers).sort()).toEqual(['Authorization', 'Content-Type']);
    expect(sent[0]!.body).toMatchObject({ model: MODEL, stream: false, messages: [{ role: 'system', content: 'Be kind.' }, { role: 'user', content: 'Hi' }] });
  });

  it('streams text in order and returns the same whole text', async () => {
    const { p, sent } = await provider({ events: [': OPENROUTER PROCESSING', delta({ role: 'assistant', content: 'Sun' }), delta({ content: 'day ' }), delta({ content: 'morning' }, 'stop'), { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { total_tokens: 9 } }, 'data: [DONE]'] });
    const pieces: string[] = [];
    const r = await p.send({ system: 's', messages: [{ role: 'user', content: 'go' }], onText: (d) => pieces.push(d) });
    expect(pieces).toEqual(['Sun', 'day ', 'morning']);
    expect(r).toEqual({ ok: true, text: 'Sunday morning' });
    expect(sent[0]!.body.stream).toBe(true);
  });

  it('puts streamed tool-call pieces together by index and runs nothing before the end', async () => {
    const { p } = await provider({
      events: [
        delta({ content: 'Renaming.' }),
        delta({ tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'renameSong', arguments: '' } }] }),
        delta({ tool_calls: [{ index: 1, id: 'call_b', type: 'function', function: { name: 'createAlbum', arguments: '{"na' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: '{"songId":"s1",' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: '"title":"Rain"}' } }] }),
        delta({ tool_calls: [{ index: 1, function: { arguments: 'me":"Road"}' } }] }, 'tool_calls'),
      ],
    });
    const r = await p.sendTools({ system: 's', turns: [{ role: 'user', text: 'do it' }], tools: [{ name: 'renameSong', description: 'd', input_schema: { type: 'object' } }], onText: () => undefined });
    expect(r).toMatchObject({
      ok: true,
      text: 'Renaming.',
      stop: 'tool_use',
      toolCalls: [
        { id: 'call_a', name: 'renameSong', input: { songId: 's1', title: 'Rain' } },
        { id: 'call_b', name: 'createAlbum', input: { name: 'Road' } },
      ],
    });
  });

  it('sends tools in the function shape with tool_choice auto, and replays a transcript', async () => {
    const { p, sent } = await provider({ json: { choices: [{ finish_reason: 'stop', message: { content: 'Done.' } }] } });
    await p.sendTools({
      system: 'sys',
      tools: [{ name: 'renameSong', description: 'Rename a song.', input_schema: { type: 'object', properties: {} } }],
      turns: [
        { role: 'user', text: 'rename' },
        { role: 'assistant', text: '', toolCalls: [{ id: 'c1', name: 'renameSong', input: { title: 'X' } }] },
        { role: 'tool', results: [{ id: 'c1', content: 'ok' }] },
      ],
    });
    expect(sent[0]!.body.tool_choice).toBe('auto');
    expect(sent[0]!.body.tools).toEqual([{ type: 'function', function: { name: 'renameSong', description: 'Rename a song.', parameters: { type: 'object', properties: {} } } }]);
    expect(sent[0]!.body.messages).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'rename' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'renameSong', arguments: '{"title":"X"}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: 'ok' },
    ]);
  });

  it('keeps bad tool-call arguments as a string, so the catalog check rejects them (R4)', async () => {
    expect(parseArguments('{"a":1}')).toEqual({ a: 1 });
    expect(parseArguments('')).toEqual({});
    expect(parseArguments('{"a":')).toBe('{"a":');
    const { p } = await provider({ json: { choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [{ id: 'x', type: 'function', function: { name: 'renameSong', arguments: '{not json' } }] } }] } });
    const r = await p.sendTools({ system: 's', turns: [{ role: 'user', text: 'go' }], tools: [] });
    expect(r).toMatchObject({ ok: true, stop: 'tool_use', toolCalls: [{ id: 'x', name: 'renameSong', input: '{not json' }] });
  });

  it('runs no tool call from a reply cut off by the token limit', async () => {
    const { p } = await provider({ events: [delta({ tool_calls: [{ index: 0, id: 'c', function: { name: 'renameSong', arguments: '{"ti' } }] }, 'length')] });
    const r = await p.sendTools({ system: 's', turns: [{ role: 'user', text: 'go' }], tools: [], onText: () => undefined });
    expect(r).toMatchObject({ ok: true, toolCalls: [], stop: 'too_long' });
  });

  it('maps a refusal and a content filter to refused', async () => {
    const a = await provider({ json: { choices: [{ finish_reason: 'content_filter', message: { content: '' } }] } });
    expect(await a.p.send({ system: 's', messages: [] })).toEqual({ ok: false, code: 'refused' });
    const b = await provider({ events: [delta({ refusal: 'No.' }, 'stop')] });
    expect(await b.p.sendTools({ system: 's', turns: [], tools: [], onText: () => undefined })).toMatchObject({ ok: true, stop: 'refused', toolCalls: [] });
  });

  it('maps HTTP errors to the same codes as the Anthropic provider', async () => {
    const cases: [number, string][] = [
      [401, 'bad_key'],
      [402, 'no_credits'],
      [403, 'refused'],
      [408, 'timeout'],
      [429, 'rate_limited'],
      [502, 'overloaded'],
      [503, 'overloaded'],
    ];
    for (const [status, code] of cases) {
      const { p } = await provider({ status, json: { error: { code: status, message: 'x' } } });
      expect(await p.send({ system: 's', messages: [] }), String(status)).toEqual({ ok: false, code });
    }
    expect(mapOpenRouterStatus(400, 'This model maximum context length is 1000 tokens')).toBe('too_long');
    expect(mapOpenRouterStatus(400, 'bad param')).toBe('failed');
  });

  it('maps an error that comes in the stream after status 200', async () => {
    const { p } = await provider({ events: [delta({ content: 'Half' }), { error: { code: 502, message: 'Provider down' }, choices: [{ delta: {}, finish_reason: 'error' }] }] });
    expect(await p.send({ system: 's', messages: [], onText: () => undefined })).toEqual({ ok: false, code: 'overloaded' });
  });

  it('maps a 200 body that holds only an error', async () => {
    const { p } = await provider({ json: { error: { code: 429, message: 'slow down' } } });
    expect(await p.sendTools({ system: 's', turns: [], tools: [] })).toEqual({ ok: false, code: 'rate_limited' });
  });

  it('maps a stream that breaks part way to offline', async () => {
    const { p } = await provider({ events: [delta({ content: 'Hel' }), delta({ content: 'lo' })], breakAfter: 1 });
    const pieces: string[] = [];
    expect(await p.send({ system: 's', messages: [], onText: (d) => pieces.push(d) })).toEqual({ ok: false, code: 'offline' });
    expect(pieces).toEqual(['Hel']);
  });

  it('maps a stop by the songwriter to failed, and sends nothing with no key or no model', async () => {
    const controller = new AbortController();
    controller.abort();
    const keys = createMemoryKeyStore();
    await keys.set('openrouter', KEY);
    const p = openRouterProvider(keys, () => MODEL, (async (_u: string, init: { signal?: AbortSignal }) => {
      if (init.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      return new Response('{}');
    }) as never);
    expect(await p.send({ system: 's', messages: [], signal: controller.signal })).toEqual({ ok: false, code: 'failed' });

    const none = await provider({ json: {} }, null);
    expect(await none.p.send({ system: 's', messages: [] })).toEqual({ ok: false, code: 'bad_key' });
    expect(none.sent).toHaveLength(0);
  });

  it('replays its own assistant message as it came, and rebuilds one from the other provider', () => {
    const own = { role: 'assistant' as const, content: 'x', tool_calls: [{ id: 'c', type: 'function' as const, function: { name: 'n', arguments: '{}' } }] };
    expect(orMessages('s', [{ role: 'assistant', text: 'x', toolCalls: [], raw: own }])[1]).toBe(own);
    expect(orMessages('s', [{ role: 'assistant', text: 'hi', toolCalls: [], raw: [{ type: 'text', text: 'hi' }] }])[1]).toEqual({ role: 'assistant', content: 'hi' });
  });
});

describe('the model picker list (epic #162 R2)', () => {
  const raw = {
    data: [
      { id: 'openai/gpt-5.6-terra', name: 'OpenAI: GPT-5.6 Terra', pricing: { prompt: '0.000001', completion: '0.000006' }, supported_parameters: ['tools', 'tool_choice'] },
      { id: 'openai/gpt-5.6-terra:batch', name: 'batch', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'tool_choice'] },
      { id: 'anthropic/claude-sonnet-5.5', name: 'Anthropic: Claude Sonnet 5.5', pricing: { prompt: '0.000002', completion: '0.00001' }, supported_parameters: ['tools', 'tool_choice'] },
      { id: 'meta/old', name: 'Old', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'tool_choice'], expiration_date: '2026-01-01' },
      { id: 'qwen/no-choice', name: 'No choice', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools'] },
      { id: 'x/bad-price', name: 'Bad', pricing: { prompt: 'n/a', completion: '0' }, supported_parameters: ['tools', 'tool_choice'] },
      { id: 'qwen/free', name: 'Qwen: Free', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'tool_choice'] },
    ],
  };

  it('keeps only usable models, sorted by company then name, with prices per million tokens', () => {
    const list = pickerModels(raw, new Date('2026-12-14'));
    expect(list.map((m) => m.id)).toEqual(['anthropic/claude-sonnet-5.5', 'openai/gpt-5.6-terra', 'qwen/free']);
    expect(list[1]).toEqual({ id: 'openai/gpt-5.6-terra', name: 'OpenAI: GPT-5.6 Terra', company: 'openai', priceIn: 1, priceOut: 6 });
    expect(pickerModels(null)).toEqual([]);
    expect(pickerModels({ data: 'x' })).toEqual([]);
  });

  it('filters by every word of the search', () => {
    const list = pickerModels(raw, new Date('2026-12-14'));
    expect(filterModels(list, 'sonnet').map((m) => m.id)).toEqual(['anthropic/claude-sonnet-5.5']);
    expect(filterModels(list, 'OPENAI terra').map((m) => m.id)).toEqual(['openai/gpt-5.6-terra']);
    expect(filterModels(list, '  ')).toHaveLength(3);
  });

  it('tests a key against the key endpoint only', async () => {
    const urls: string[] = [];
    const f = (status: number) => async (url: string) => {
      urls.push(url);
      return { status, json: async () => ({}) };
    };
    expect(await testOpenRouterKey(KEY, f(200))).toBe('works');
    expect(await testOpenRouterKey(KEY, f(401))).toBe('rejected');
    expect(await testOpenRouterKey(KEY, f(500))).toBe('unavailable');
    expect(await testOpenRouterKey(KEY, async () => Promise.reject(new Error('down')))).toBe('offline');
    expect(new Set(urls)).toEqual(new Set(['https://openrouter.ai/api/v1/key']));
  });
});
