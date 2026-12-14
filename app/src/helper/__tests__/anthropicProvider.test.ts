import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { ANTHROPIC_BASE_URL, anthropicProvider, type AnthropicReply } from '../anthropicProvider';
import { createMemoryKeyStore } from '../keyStore';

const headers = new Headers();
const apiError = (Cls: new (...a: never[]) => Error, status: number, msg = 'x') =>
  (Cls as unknown as { generate(s: number, e: unknown, m: string, h: Headers): Error }).generate(status, { error: { message: msg } }, msg, headers);

async function providerFor(outcome: AnthropicReply | Error) {
  const keys = createMemoryKeyStore();
  await keys.set('anthropic', 'sk-test-key');
  const calls: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming[] = [];
  const provider = anthropicProvider(keys, () => ({
    beta: {
      messages: {
        stream: () => {
          throw new Error('not streamed');
        },
        create: async (body) => {
          calls.push(body);
          if (outcome instanceof Error) throw outcome;
          return outcome;
        },
      },
    },
  }));
  return { provider, calls };
}
const send = (p: Awaited<ReturnType<typeof providerFor>>['provider']) => p.send({ system: 's', messages: [{ role: 'user', content: 'hi' }] });

describe('anthropicProvider', () => {
  it('sends the decided request and reads text blocks only', async () => {
    const { provider, calls } = await providerFor({ stop_reason: 'end_turn', content: [{ type: 'thinking' }, { type: 'text', text: 'a' }, { type: 'text', text: 'b' }] });
    expect(await send(provider)).toEqual({ ok: true, text: 'ab' });
    const body = calls[0]!;
    expect(body).toMatchObject({ model: 'claude-sonnet-5-5', max_tokens: 16000, output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', system: 's' });
    for (const k of ['temperature', 'top_p', 'top_k', 'thinking']) expect(body).not.toHaveProperty(k);
  });

  it('says bad_key with no key saved, without calling', async () => {
    const provider = anthropicProvider(createMemoryKeyStore(), () => {
      throw new Error('should not be called');
    });
    expect(await send(provider)).toEqual({ ok: false, code: 'bad_key' });
  });

  it('maps stop reasons', async () => {
    expect(await send((await providerFor({ stop_reason: 'refusal', content: [] })).provider)).toEqual({ ok: false, code: 'refused' });
    expect(await send((await providerFor({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{' }] })).provider)).toEqual({ ok: false, code: 'too_long' });
  });

  it.each([
    ['401', () => apiError(Anthropic.AuthenticationError, 401), 'bad_key'],
    ['403', () => apiError(Anthropic.PermissionDeniedError, 403), 'bad_key'],
    ['429', () => apiError(Anthropic.RateLimitError, 429), 'rate_limited'],
    ['400 too long', () => apiError(Anthropic.BadRequestError, 400, 'prompt is too long: 300000 tokens'), 'too_long'],
    ['400 other', () => apiError(Anthropic.BadRequestError, 400, 'bad field'), 'failed'],
    ['413', () => apiError(Anthropic.ContentTooLargeError, 413), 'too_long'],
    ['500', () => apiError(Anthropic.InternalServerError, 500), 'overloaded'],
    ['529', () => apiError(Anthropic.InternalServerError, 529), 'overloaded'],
    ['connection', () => new Anthropic.APIConnectionError({ message: 'down' }), 'offline'],
    ['timeout', () => new Anthropic.APIConnectionTimeoutError(), 'timeout'],
    ['other', () => new Error('boom'), 'failed'],
  ])('maps %s', async (_n, make, code) => {
    expect(await send((await providerFor(make())).provider)).toEqual({ ok: false, code });
  });
});

describe('anthropicProvider with the real SDK client', () => {
  it('sends the decided request to api.anthropic.com and reads the text back', async () => {
    const keys = createMemoryKeyStore();
    await keys.set('anthropic', 'sk-test-key');
    const seen: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
    const fakeFetch = async (url: unknown, init?: RequestInit) => {
      seen.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'hello' }], usage: { input_tokens: 1, output_tokens: 1 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const provider = anthropicProvider(keys, (apiKey) => new Anthropic({ apiKey, baseURL: ANTHROPIC_BASE_URL, dangerouslyAllowBrowser: true, maxRetries: 0, fetch: fakeFetch as never }) as never);
    expect(await provider.send({ system: 'sys', messages: [{ role: 'user', content: 'hi' }] })).toEqual({ ok: true, text: 'hello' });
    const { url, headers, body } = seen[0]!;
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://api.anthropic.com');
    expect(parsed.pathname).toBe('/v1/messages');
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    // This SDK version sends the key as a bearer token.
    expect(headers.get('authorization') ?? headers.get('x-api-key')).toContain('sk-test-key');
    expect(body).toMatchObject({ model: 'claude-sonnet-5-5', output_config: { effort: 'medium' }, fallbacks: 'default', system: 'sys', messages: [{ role: 'user', content: 'hi' }] });
    expect(body.max_tokens).toBeGreaterThan(0);
    for (const k of ['temperature', 'top_p', 'top_k', 'thinking']) expect(body).not.toHaveProperty(k);
  });

  it('maps each tier to its model, with the real client and an injected fetch', async () => {
    const keys = createMemoryKeyStore();
    await keys.set('anthropic', 'sk-test-key');
    type Body = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
    const sent: { body: Body; headers: Headers }[] = [];
    const fakeFetch = async (_url: unknown, init?: { body?: unknown; headers?: unknown }) => {
      sent.push({ body: JSON.parse(String(init?.body)) as Body, headers: new Headers(init?.headers as HeadersInit) });
      return new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const provider = anthropicProvider(keys, (apiKey) => new Anthropic({ apiKey, baseURL: ANTHROPIC_BASE_URL, fetch: fakeFetch as never, maxRetries: 0 }) as never);
    const messages = [{ role: 'user' as const, content: 'hi' }];
    expect(await provider.send({ system: 's', messages, tier: 'fast', maxTokens: 8000 })).toEqual({ ok: true, text: 'ok' });
    await provider.send({ system: 's', messages });
    const [fast, normal] = sent as [(typeof sent)[number], (typeof sent)[number]];
    expect(fast.body).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 8000, output_config: { effort: 'low' } });
    for (const k of ['fallbacks', 'betas']) expect(fast.body).not.toHaveProperty(k);
    expect(fast.headers.get('anthropic-beta') ?? '').not.toContain('server-side-fallback-2026-07-01');
    expect(normal.body).toMatchObject({ model: 'claude-sonnet-5-5', max_tokens: 16000, output_config: { effort: 'medium' }, fallbacks: 'default' });
    expect(normal.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
  });
});
