// The official SDK gives us typed errors and the server-side fallback beta, so we do not hand-roll fetch calls.
import Anthropic from '@anthropic-ai/sdk';
import type { ChatProvider, ModelTier, ProviderResult } from './chatProvider';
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
  beta: { messages: { create(body: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, options?: { signal?: AbortSignal }): Promise<AnthropicReply> } };
}
export interface AnthropicReply {
  stop_reason?: string | null;
  content: { type: string; text?: string }[];
}

export type ClientFactory = (apiKey: string) => AnthropicLike;

// The app calls Anthropic directly with the songwriter's own key (docs/decisions.md, 2026-12-10).
const defaultFactory: ClientFactory = (apiKey) =>
  new Anthropic({ apiKey, baseURL: ANTHROPIC_BASE_URL, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 90_000 }) as unknown as AnthropicLike;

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

/** The key is read from the key store at send time and never logged. */
export function anthropicProvider(keys: Pick<KeyStore, 'get'>, makeClient: ClientFactory = defaultFactory): ChatProvider {
  return {
    async send({ system, messages, signal, tier, maxTokens }) {
      try {
        const key = await keys.get('anthropic');
        if (!key) return { ok: false, code: 'bad_key' };
        // No temperature, top_p, top_k, thinking-disabled or prefill: this model rejects them.
        const reply = await makeClient(key).beta.messages.create(
          {
            ...requestBody(tier, maxTokens),
            system,
            messages,
          },
          { signal },
        );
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
