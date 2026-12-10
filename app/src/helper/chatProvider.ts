/**
 * What the song chat needs from a model provider. No vendor types here, so an
 * OpenAI provider (#66) can sit behind the same interface.
 */
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** `fast` is for small look-ups (rhymes); `default` is the main model. Each provider maps these to its own models. */
export type ModelTier = 'fast' | 'default';

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  tier?: ModelTier;
  /** Most the reply may use. The provider has its own default for the chat. */
  maxTokens?: number;
  signal?: AbortSignal;
}

export type ProviderErrorCode = 'rate_limited' | 'too_long' | 'bad_key' | 'offline' | 'overloaded' | 'refused' | 'timeout' | 'failed';

export type ProviderResult = { ok: true; text: string } | { ok: false; code: ProviderErrorCode };

export interface ChatProvider {
  send(req: ChatRequest): Promise<ProviderResult>;
}

/** A provider that returns scripted replies in order, for tests and e2e. It records each request. */
export function fakeProvider(script: (ProviderResult | string | ((req: ChatRequest) => ProviderResult | string))[]): ChatProvider & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  let next = 0;
  return {
    requests,
    async send(req) {
      requests.push(req);
      const step = script[Math.min(next++, script.length - 1)];
      const out = typeof step === 'function' ? step(req) : step;
      return typeof out === 'string' ? { ok: true, text: out } : out;
    },
  };
}
