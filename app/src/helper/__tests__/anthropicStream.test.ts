import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { anthropicProvider, type AnthropicLike, type AnthropicReply } from '../anthropicProvider';
import { fakeProvider, fakeToolProvider, toolEnd, type ToolTurnRequest } from '../chatProvider';
import { createMemoryKeyStore } from '../keyStore';

const toolReply: AnthropicReply = {
  stop_reason: 'tool_use',
  content: [{ type: 'text', text: 'Looking now.' }, { type: 'tool_use', id: 'tu_1', name: 'listAlbums', input: {} }],
};

/** A client whose `stream()` emits the scripted deltas, then ends with `final` (or throws `cut`). `create` gives the same reply. */
async function providerFor(deltas: string[], final: AnthropicReply, cut?: Error) {
  const keys = createMemoryKeyStore();
  await keys.set('anthropic', 'sk-test-key');
  const used: string[] = [];
  const client: AnthropicLike = {
    beta: {
      messages: {
        create: async () => {
          used.push('create');
          return final;
        },
        stream: (_body, options) => {
          used.push('stream');
          let listener: (d: string) => void = () => {};
          return {
            on(_event, l) {
              listener = l;
              return this;
            },
            async finalMessage() {
              for (const d of deltas) {
                if (options?.signal?.aborted) throw new Anthropic.APIUserAbortError();
                listener(d);
                await Promise.resolve();
              }
              if (cut) throw cut;
              return final;
            },
          };
        },
      },
    },
  };
  return { provider: anthropicProvider(keys, () => client), used };
}
const toolReq = (extra: Partial<ToolTurnRequest> = {}): ToolTurnRequest => ({ system: 's', turns: [{ role: 'user', text: 'hi' }], tools: [], ...extra });

describe('anthropicProvider streaming', () => {
  it('sends text deltas in order and returns what the non-streamed path returns', async () => {
    const final: AnthropicReply = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hello there' }] };
    const { provider, used } = await providerFor(['Hel', 'lo ', 'there'], final);
    const got: string[] = [];
    const streamed = await provider.send({ system: 's', messages: [{ role: 'user', content: 'hi' }], onText: (d) => got.push(d) });
    expect(got).toEqual(['Hel', 'lo ', 'there']);
    const plain = await provider.send({ system: 's', messages: [{ role: 'user', content: 'hi' }] });
    expect(streamed).toEqual(plain);
    expect(used).toEqual(['stream', 'create']);
  });

  it('gives the same tool result streamed and not, with whole tool calls and the raw content', async () => {
    const { provider } = await providerFor(['Looking ', 'now.'], toolReply);
    const got: string[] = [];
    const streamed = await provider.sendTools(toolReq({ onText: (d) => got.push(d) }));
    expect(got.join('')).toBe('Looking now.');
    expect(streamed).toEqual(await provider.sendTools(toolReq()));
    expect(streamed).toEqual({ ok: true, text: 'Looking now.', toolCalls: [{ id: 'tu_1', name: 'listAlbums', input: {} }], stop: 'tool_use', raw: toolReply.content });
  });

  it('maps refusal and max_tokens the same when streaming', async () => {
    const refuse = await providerFor(['x'], { stop_reason: 'refusal', content: [] });
    expect(await refuse.provider.send({ system: 's', messages: [], onText: () => {} })).toEqual({ ok: false, code: 'refused' });
    const long = await providerFor(['{'], { stop_reason: 'max_tokens', content: [{ type: 'tool_use', id: 'x', name: 'n', input: {} }] });
    expect(await long.provider.sendTools(toolReq({ onText: () => {} }))).toMatchObject({ ok: true, stop: 'too_long', toolCalls: [] });
  });

  it('says offline when the stream is cut part way, and returns no tool call', async () => {
    const { provider } = await providerFor(['Looking '], toolReply, new TypeError('network connection was lost'));
    const got: string[] = [];
    expect(await provider.sendTools(toolReq({ onText: (d) => got.push(d) }))).toEqual({ ok: false, code: 'offline' });
    expect(got).toEqual(['Looking ']);
    expect(await provider.send({ system: 's', messages: [], onText: () => {} })).toEqual({ ok: false, code: 'offline' });
  });

  it('keeps the usual mapping for an API error in the stream', async () => {
    const err = (Anthropic.RateLimitError as unknown as { generate(s: number, e: unknown, m: string, h: Headers): Error }).generate(429, { error: { message: 'x' } }, 'x', new Headers());
    const { provider } = await providerFor([], toolReply, err);
    expect(await provider.send({ system: 's', messages: [], onText: () => {} })).toEqual({ ok: false, code: 'rate_limited' });
  });

  it('stops at once when the signal aborts', async () => {
    const { provider } = await providerFor(['a', 'b', 'c'], toolReply);
    const controller = new AbortController();
    const got: string[] = [];
    const result = await provider.send({
      system: 's',
      messages: [],
      signal: controller.signal,
      onText: (d) => {
        got.push(d);
        controller.abort();
      },
    });
    expect(got).toEqual(['a']);
    expect(result).toEqual({ ok: false, code: 'failed' });
  });
});

describe('fake providers with scripted deltas', () => {
  it('stream the deltas and return their join', async () => {
    const chat = fakeProvider([{ deltas: ['a', 'b'] }]);
    const got: string[] = [];
    expect(await chat.send({ system: '', messages: [], onText: (d) => got.push(d) })).toEqual({ ok: true, text: 'ab' });
    expect(got).toEqual(['a', 'b']);
    const tools = fakeToolProvider([{ deltas: ['x', 'y'], result: toolEnd('xy') }]);
    const seen: string[] = [];
    expect(await tools.sendTools(toolReq({ onText: (d) => seen.push(d) }))).toEqual(toolEnd('xy'));
    expect(seen).toEqual(['x', 'y']);
  });
});
