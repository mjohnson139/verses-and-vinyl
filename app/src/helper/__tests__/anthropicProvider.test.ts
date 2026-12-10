import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { anthropicProvider, type AnthropicReply } from '../anthropicProvider';
import { createMemoryKeyStore } from '../keyStore';

const headers = new Headers();
const apiError = (Cls: new (...a: never[]) => Error, status: number, msg = 'x') =>
  (Cls as unknown as { generate(s: number, e: unknown, m: string, h: Headers): Error }).generate(status, { error: { message: msg } }, msg, headers);

async function providerFor(outcome: AnthropicReply | Error) {
  const keys = createMemoryKeyStore();
  await keys.set('anthropic', 'sk-test-key');
  const calls: Record<string, unknown>[] = [];
  const provider = anthropicProvider(keys, () => ({
    beta: {
      messages: {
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
    ['timeout', () => new Anthropic.APIConnectionTimeoutError(), 'offline'],
    ['other', () => new Error('boom'), 'failed'],
  ])('maps %s', async (_n, make, code) => {
    expect(await send((await providerFor(make())).provider)).toEqual({ ok: false, code });
  });
});
