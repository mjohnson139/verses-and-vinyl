// The official SDK gives us typed errors and the server-side fallback beta, so we do not hand-roll fetch calls.
import Anthropic from '@anthropic-ai/sdk';
import type { ChatProvider, ModelTier, ProviderResult, ToolProvider, ToolTurn, ToolTurnResult } from './chatProvider';
import type { KeyStore } from './keyStore';

/** Fixed, so no env var or profile can send the key and the song anywhere else. */
export const ANTHROPIC_BASE_URL = 'https://api.anthropic.com';
export const CHAT_MODEL = 'claude-sonnet-5-5';
export const FAST_MODEL = 'claude-haiku-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** Haiku has no server-side fallback, so the fast tier sends neither the beta nor `fallbacks`. */
type BodyParams = Pick<Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, 'model' | 'max_tokens' | 'output_config' | 'betas' | 'fallbacks'>;

export function requestBody(tier: ModelTier | undefined, maxTokens: number | undefined): BodyParams {
  if (tier === 'fast') return { model: FAST_MODEL, max_tokens: maxTokens ?? 8000, output_config: { effort: 'low' } };
  return { model: CHAT_MODEL, max_tokens: maxTokens ?? 16000, output_config: { effort: 'medium' }, betas: [FALLBACK_BETA], fallbacks: 'default' };
}

/** The slice of the SDK client this provider uses, so tests can replace it. */
export interface AnthropicLike {
  beta: {
    messages: {
      create(body: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, options?: { signal?: AbortSignal }): Promise<AnthropicReply>;
      /** The SDK's streaming helper: `on('text')` for each delta, `finalMessage()` for the whole reply. */
      stream(body: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, options?: { signal?: AbortSignal }): AnthropicStream;
    };
  };
}
export interface AnthropicStream {
  on(event: 'text', listener: (delta: string) => void): unknown;
  finalMessage(): Promise<AnthropicReply>;
}
export interface AnthropicReply {
  stop_reason?: string | null;
  content: { type: string; text?: string; id?: string; name?: string; input?: unknown }[];
}

export type ClientFactory = (apiKey: string) => AnthropicLike;

// The app calls Anthropic directly with the songwriter's own key (docs/decisions.md, 2026-12-10).
// `fetchImpl` is `expo/fetch` on iPhone and Android, so the body streams (chatProviderFor.ts). Undefined: the platform's own fetch.
const defaultFactory = (fetchImpl?: typeof fetch): ClientFactory => (apiKey) =>
  new Anthropic({ apiKey, baseURL: ANTHROPIC_BASE_URL, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 90_000, fetch: fetchImpl }) as unknown as AnthropicLike;

/** Most specific class first. Uses the SDK's typed errors. */
export function mapAnthropicError(e: unknown): ProviderResult & { ok: false } {
  const fail = (code: Extract<ProviderResult, { ok: false }>['code']) => ({ ok: false as const, code });
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fail('bad_key');
  if (e instanceof Anthropic.RateLimitError) return fail('rate_limited');
  if (e instanceof Anthropic.ContentTooLargeError) return fail('too_long');
  if (e instanceof Anthropic.BadRequestError) return fail(/too long|too large|token|context/i.test(e.message) ? 'too_long' : 'failed');
  if (e instanceof Anthropic.APIError && e.status === 413) return fail('too_long');
  if (e instanceof Anthropic.InternalServerError || (e instanceof Anthropic.APIError && e.status === 529)) return fail('overloaded');
  if (e instanceof Anthropic.APIUserAbortError) return fail('failed');
  if (e instanceof Anthropic.APIConnectionTimeoutError) return fail('timeout');
  if (e instanceof Anthropic.APIConnectionError) return fail('offline');
  return fail('failed');
}

type Message = Anthropic.Beta.Messages.BetaMessageParam;
type Body = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/**
 * One reply. With `onText` it streams and forwards each text delta; the result is the same message either way.
 * Tool calls are read from the final message, so a call is never run before its block is complete.
 */
async function getReply(client: AnthropicLike, body: Body, signal: AbortSignal | undefined, onText?: (delta: string) => void): Promise<AnthropicReply> {
  if (!onText) return client.beta.messages.create(body, { signal });
  const stream = client.beta.messages.stream(body, { signal });
  stream.on('text', onText);
  try {
    return await stream.finalMessage();
  } catch (e) {
    // A stream that dies part way is a lost connection, not a model error. A stop is still a stop.
    if (e instanceof Anthropic.APIError || signal?.aborted) throw e;
    throw new Anthropic.APIConnectionError({ cause: e instanceof Error ? e : undefined });
  }
}

/** The transcript as API messages. An assistant turn goes back as the content blocks it came in, thinking blocks unchanged. */
export function toolMessages(turns: ToolTurn[]): Message[] {
  return turns.map((t): Message => {
    if (t.role === 'user') return { role: 'user', content: t.text };
    if (t.role === 'tool') {
      // All the results of one assistant turn go in ONE user message.
      return { role: 'user', content: t.results.map((r) => ({ type: 'tool_result' as const, tool_use_id: r.id, content: r.content, ...(r.isError ? { is_error: true } : {}) })) };
    }
    const content = Array.isArray(t.raw)
      ? t.raw
      : [
          ...(t.text ? [{ type: 'text', text: t.text }] : []),
          ...t.toolCalls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.input })),
        ];
    return { role: 'assistant', content: content as never };
  });
}

/** The key is read from the key store at send time and never logged. */
export function anthropicProvider(keys: Pick<KeyStore, 'get'>, makeClientOrDefault?: ClientFactory, fetchImpl?: typeof fetch): ChatProvider & ToolProvider {
  const makeClient = makeClientOrDefault ?? defaultFactory(fetchImpl);
  return {
    async sendTools({ system, turns, tools, signal, maxTokens, onText }): Promise<ToolTurnResult> {
      try {
        const key = await keys.get('anthropic');
        if (!key) return { ok: false, code: 'bad_key' };
        // `auto` only: this model refuses a forced tool choice. No thinking setting: it cannot be turned off.
        const reply = await getReply(
          makeClient(key),
          {
            ...requestBody('default', maxTokens),
            system,
            messages: toolMessages(turns),
            tools: tools as unknown as Anthropic.Beta.Messages.BetaTool[],
            tool_choice: { type: 'auto' },
          },
          signal,
          onText,
        );
        const text = reply.content.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
        if (reply.stop_reason === 'refusal') return { ok: true, text, toolCalls: [], stop: 'refused', raw: reply.content };
        // A reply cut off by the token limit may hold half a tool call: run none of it.
        if (reply.stop_reason === 'max_tokens' || reply.stop_reason === 'model_context_window_exceeded') return { ok: true, text, toolCalls: [], stop: 'too_long', raw: reply.content };
        const toolCalls = reply.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: String(b.id), name: String(b.name), input: b.input }));
        // pause_turn or a reason we do not know: no calls to run and no finished answer.
        const known = ['end_turn', 'stop_sequence', 'tool_use'];
        if (!toolCalls.length && !known.includes(String(reply.stop_reason))) return { ok: false, code: 'failed' };
        return { ok: true, text, toolCalls, stop: toolCalls.length ? 'tool_use' : 'end', raw: reply.content };
      } catch (e) {
        return mapAnthropicError(e);
      }
    },
    async send({ system, messages, signal, tier, maxTokens, onText }) {
      try {
        const key = await keys.get('anthropic');
        if (!key) return { ok: false, code: 'bad_key' };
        // No temperature, top_p, top_k, thinking-disabled or prefill: this model rejects them.
        const reply = await getReply(makeClient(key), { ...requestBody(tier, maxTokens), system, messages }, signal, onText);
        if (reply.stop_reason === 'refusal') return { ok: false, code: 'refused' };
        if (reply.stop_reason === 'max_tokens') return { ok: false, code: 'too_long' };
        const text = reply.content.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
        return { ok: true, text };
      } catch (e) {
        return mapAnthropicError(e);
      }
    },
  };
}
