import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { anthropicProvider, toolMessages, type AnthropicReply } from '../anthropicProvider';
import type { ToolTurnRequest } from '../chatProvider';
import { createMemoryKeyStore } from '../keyStore';

const tools = [{ name: 'listAlbums', description: 'List albums.', input_schema: { type: 'object', properties: {} } }];
const raw = [{ type: 'thinking', thinking: 'hm', signature: 'sig' }, { type: 'text', text: 'Looking.' }, { type: 'tool_use', id: 'tu_1', name: 'listAlbums', input: {} }, { type: 'tool_use', id: 'tu_2', name: 'listAlbums', input: {} }];
const req = (extra: Partial<ToolTurnRequest> = {}): ToolTurnRequest => ({
  system: 'sys',
  turns: [
    { role: 'user', text: 'hi' },
    { role: 'assistant', text: 'Looking.', toolCalls: [{ id: 'tu_1', name: 'listAlbums', input: {} }, { id: 'tu_2', name: 'listAlbums', input: {} }], raw },
    { role: 'tool', results: [{ id: 'tu_1', content: 'ok' }, { id: 'tu_2', content: 'bad', isError: true }] },
  ],
  tools,
  ...extra,
});

async function providerFor(outcome: AnthropicReply | Error) {
  const keys = createMemoryKeyStore();
  await keys.set('anthropic', 'sk-test-key');
  const calls: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming[] = [];
  const provider = anthropicProvider(keys, () => ({
    beta: { messages: { stream: () => { throw new Error('not streamed'); }, create: async (body) => { calls.push(body); if (outcome instanceof Error) throw outcome; return outcome; } } },
  }));
  return { provider, calls };
}

describe('anthropicProvider.sendTools', () => {
  it('sends the tools with tool_choice auto, the chat betas, and no thinking, temperature or forced choice', async () => {
    const { provider, calls } = await providerFor({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done.' }] });
    expect(await provider.sendTools(req())).toEqual({ ok: true, text: 'Done.', toolCalls: [], stop: 'end', raw: [{ type: 'text', text: 'Done.' }] });
    const body = calls[0]!;
    expect(body).toMatchObject({ model: 'claude-sonnet-5-5', system: 'sys', tools, tool_choice: { type: 'auto' }, output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    for (const k of ['temperature', 'top_p', 'top_k', 'thinking']) expect(body).not.toHaveProperty(k);
    expect(JSON.stringify(body)).not.toContain('eager_input_streaming');
  });

  it('replays the assistant content unchanged and sends all tool results in one user message with is_error', async () => {
    const { provider, calls } = await providerFor({ stop_reason: 'end_turn', content: [] });
    await provider.sendTools(req());
    const messages = calls[0]!.messages;
    expect(messages).toHaveLength(3);
    expect(messages[0]).toEqual({ role: 'user', content: 'hi' });
    expect(messages[1]).toEqual({ role: 'assistant', content: raw });
    expect(messages[2]).toEqual({
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 'tu_1', content: 'ok' }, { type: 'tool_result', tool_use_id: 'tu_2', content: 'bad', is_error: true }],
    });
  });

  it('builds the assistant blocks itself when there is no raw copy', () => {
    const m = toolMessages([{ role: 'assistant', text: 'a', toolCalls: [{ id: 'x', name: 'n', input: { k: 1 } }] }]);
    expect(m[0]).toEqual({ role: 'assistant', content: [{ type: 'text', text: 'a' }, { type: 'tool_use', id: 'x', name: 'n', input: { k: 1 } }] });
  });

  it('reads tool_use blocks as calls, with the input as given', async () => {
    const { provider } = await providerFor({ stop_reason: 'tool_use', content: raw });
    const out = await provider.sendTools(req());
    expect(out).toMatchObject({ ok: true, stop: 'tool_use', text: 'Looking.', raw });
    expect(out.ok && out.toolCalls).toEqual([{ id: 'tu_1', name: 'listAlbums', input: {} }, { id: 'tu_2', name: 'listAlbums', input: {} }]);
  });

  it('maps refusal and max_tokens to a stop with no calls', async () => {
    const half = [{ type: 'tool_use', id: 'tu_9', name: 'listAlbums', input: {} }];
    expect(await (await providerFor({ stop_reason: 'refusal', content: half })).provider.sendTools(req())).toMatchObject({ ok: true, stop: 'refused', toolCalls: [] });
    expect(await (await providerFor({ stop_reason: 'max_tokens', content: half })).provider.sendTools(req())).toMatchObject({ ok: true, stop: 'too_long', toolCalls: [] });
  });

  it('maps a full context window to too_long, and an unknown or paused stop with no calls to failed', async () => {
    const full = await providerFor({ stop_reason: 'model_context_window_exceeded', content: [{ type: 'text', text: 'x' }] });
    expect(await full.provider.sendTools(req())).toMatchObject({ ok: true, stop: 'too_long', toolCalls: [] });
    for (const stop of ['pause_turn', 'something_new', null]) {
      const { provider } = await providerFor({ stop_reason: stop, content: [{ type: 'text', text: 'x' }] });
      expect(await provider.sendTools(req())).toEqual({ ok: false, code: 'failed' });
    }
    const { provider } = await providerFor({ stop_reason: 'stop_sequence', content: [] });
    expect(await provider.sendTools(req())).toMatchObject({ ok: true, stop: 'end' });
  });

  it('says bad_key with no key saved, and maps API errors', async () => {
    expect(await anthropicProvider(createMemoryKeyStore(), () => { throw new Error('no'); }).sendTools(req())).toEqual({ ok: false, code: 'bad_key' });
    const h = new Headers();
    const gen = (Cls: unknown, status: number) => (Cls as { generate(s: number, e: unknown, m: string, h: Headers): Error }).generate(status, { error: { message: 'x' } }, 'x', h);
    expect(await (await providerFor(gen(Anthropic.RateLimitError, 429))).provider.sendTools(req())).toEqual({ ok: false, code: 'rate_limited' });
    expect(await (await providerFor(new Anthropic.APIConnectionError({ message: 'down' }))).provider.sendTools(req())).toEqual({ ok: false, code: 'offline' });
    expect(await (await providerFor(gen(Anthropic.InternalServerError, 500))).provider.sendTools(req())).toEqual({ ok: false, code: 'overloaded' });
  });
});
