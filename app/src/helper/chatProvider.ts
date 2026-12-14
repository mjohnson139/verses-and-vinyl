/**
 * What the song chat needs from a model provider. No vendor types here, so Anthropic and OpenRouter (epic #162)
 * sit behind the same interface.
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
  /**
   * A provider that can stream calls this for each piece of reply text, in order, and still returns the whole
   * result. A provider that cannot stream ignores it. Callers that pass nothing see no change.
   */
  onText?: (delta: string) => void;
}

/** `no_credits`: the songwriter's OpenRouter account has no credits left (HTTP 402). */
export type ProviderErrorCode = 'rate_limited' | 'too_long' | 'bad_key' | 'no_credits' | 'offline' | 'overloaded' | 'refused' | 'timeout' | 'failed';

export type ProviderResult = { ok: true; text: string } | { ok: false; code: ProviderErrorCode };

export interface ChatProvider {
  send(req: ChatRequest): Promise<ProviderResult>;
}

/** A scripted reply that streams: `deltas` go to `onText` one by one, and the result is their join (or `result`). */
export interface StreamStep<R> {
  deltas: string[];
  result?: R;
}

/** A provider that returns scripted replies in order, for tests and e2e. It records each request. */
export function fakeProvider(script: (ProviderResult | string | StreamStep<ProviderResult> | ((req: ChatRequest) => ProviderResult | string))[]): ChatProvider & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  let next = 0;
  return {
    requests,
    async send(req) {
      requests.push(req);
      const step = script[Math.min(next++, script.length - 1)];
      if (typeof step === 'object' && 'deltas' in step) {
        step.deltas.forEach((d) => req.onText?.(d));
        return step.result ?? { ok: true, text: step.deltas.join('') };
      }
      const out = typeof step === 'function' ? step(req) : step;
      return typeof out === 'string' ? { ok: true, text: out } : out;
    },
  };
}

// ---- Tool use (the app helper, epic #137): the same seam, with tools. No vendor types. ----

export interface ToolDef {
  name: string;
  description: string;
  input_schema: object;
}

export interface ToolCall {
  id: string;
  name: string;
  /** As the model gave it. Nothing has checked it yet. */
  input: unknown;
}

export interface ToolResult {
  /** The id of the call this answers. */
  id: string;
  content: string;
  isError?: boolean;
}

/** One turn of the transcript. A provider replays these on the next request. */
export type ToolTurn =
  | { role: 'user'; text: string }
  /** `raw` is the provider's own copy of the reply (the Anthropic provider keeps its content blocks, thinking included). Pass it back unchanged. */
  | { role: 'assistant'; text: string; toolCalls: ToolCall[]; raw?: unknown }
  /** The answers to every call of the turn before it, in one message. */
  | { role: 'tool'; results: ToolResult[] };

export interface ToolTurnRequest {
  system: string;
  turns: ToolTurn[];
  tools: ToolDef[];
  maxTokens?: number;
  signal?: AbortSignal;
  /** As on `ChatRequest`. Text only: a tool call is returned whole, never in pieces. */
  onText?: (delta: string) => void;
}

export type ToolTurnResult =
  | { ok: true; text: string; toolCalls: ToolCall[]; stop: 'end' | 'tool_use' | 'too_long' | 'refused'; raw?: unknown }
  | { ok: false; code: ProviderErrorCode };

export interface ToolProvider {
  sendTools(req: ToolTurnRequest): Promise<ToolTurnResult>;
}

/** A tool provider that returns scripted replies in order (the last one repeats). It records each request. */
export function fakeToolProvider(
  script: (ToolTurnResult | StreamStep<ToolTurnResult> | ((req: ToolTurnRequest) => ToolTurnResult))[],
): ToolProvider & { requests: ToolTurnRequest[] } {
  const requests: ToolTurnRequest[] = [];
  let next = 0;
  return {
    requests,
    async sendTools(req) {
      requests.push(structuredClone({ ...req, signal: undefined, onText: undefined }));
      const step = script[Math.min(next++, script.length - 1)]!;
      if (typeof step === 'object' && 'deltas' in step) {
        step.deltas.forEach((d) => req.onText?.(d));
        return step.result ?? toolEnd(step.deltas.join(''));
      }
      return typeof step === 'function' ? step(req) : step;
    },
  };
}

/** A reply that calls tools. */
export const toolUse = (calls: { name: string; input: unknown; id?: string }[], text = ''): ToolTurnResult => ({
  ok: true,
  text,
  stop: 'tool_use',
  toolCalls: calls.map((c, i) => ({ id: c.id ?? `call_${i + 1}`, name: c.name, input: c.input })),
});

/** A reply that ends the turn with words. */
export const toolEnd = (text: string): ToolTurnResult => ({ ok: true, text, stop: 'end', toolCalls: [] });
