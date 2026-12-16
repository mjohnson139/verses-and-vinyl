import type { ChatProvider, ProviderErrorCode, ProviderResult, ToolCall, ToolDef, ToolProvider, ToolTurn, ToolTurnResult } from './chatProvider';
import type { KeyStore } from './keyStore';
import { readSse } from './sse';

/**
 * OpenRouter, the second provider (epic #162). Its OpenAI-style Chat Completions API, called with plain `fetch`:
 * no SDK and no new package (spike #163, `docs/solutions/spikes/openrouter-tools-and-streaming.md`).
 * Fixed, so nothing can send the key and the song anywhere else.
 */
export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const TIMEOUT_MS = 90_000;

type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<Response>;

/** One OpenAI-style message. */
export type OrMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: OrToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
interface OrToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

/** A reply, streamed or not, read into one shape. `error` is an error that came in a 200 body or chunk. */
interface Completion {
  text: string;
  calls: { id: string; name: string; arguments: string }[];
  finish: string | null;
  refusal: boolean;
  error: { code?: unknown; message?: string } | null;
  /** The assistant message as OpenRouter sent it, for the next turn. */
  message: OrMessage & { role: 'assistant' };
}

/** HTTP status (or the `code` of an error body) to the seam's codes. */
export function mapOpenRouterStatus(status: number, message = ''): ProviderErrorCode {
  if (status === 401) return 'bad_key';
  if (status === 402) return 'no_credits';
  if (status === 403) return 'refused';
  if (status === 408) return 'timeout';
  if (status === 413) return 'too_long';
  if (status === 429) return 'rate_limited';
  if (status === 400) return /context|too long|too large|tokens/i.test(message) ? 'too_long' : 'failed';
  if (status === 502 || status === 503 || status === 529 || status >= 500) return 'overloaded';
  return 'failed';
}

export const toolDefs = (tools: ToolDef[]) => tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.input_schema } }));

/** The transcript as OpenAI-style messages. An assistant turn from this provider goes back as it came. */
export function orMessages(system: string, turns: ToolTurn[]): OrMessage[] {
  const out: OrMessage[] = [{ role: 'system', content: system }];
  for (const t of turns) {
    if (t.role === 'user') out.push({ role: 'user', content: t.text });
    else if (t.role === 'tool') t.results.forEach((r) => out.push({ role: 'tool', tool_call_id: r.id, content: r.isError ? `Error: ${r.content}` : r.content }));
    else {
      const raw = t.raw as { role?: unknown } | undefined;
      // A reply from the other provider (a list of content blocks) is rebuilt from the plain fields.
      if (raw && !Array.isArray(raw) && raw.role === 'assistant') out.push(raw as OrMessage);
      else
        out.push({
          role: 'assistant',
          content: t.text || null,
          ...(t.toolCalls.length ? { tool_calls: t.toolCalls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } })) } : {}),
        });
    }
  }
  return out;
}

/**
 * A tool call's arguments come as a JSON string. A string that does not parse stays a string: the catalog check
 * rejects it like any other bad input (#137 R3), so a model that writes bad JSON can never crash the app.
 */
export function parseArguments(args: string): unknown {
  if (!args.trim()) return {};
  try {
    return JSON.parse(args) as unknown;
  } catch {
    return args;
  }
}

async function complete(fetchImpl: FetchFn, key: string, body: Record<string, unknown>, signal: AbortSignal | undefined, onText?: (d: string) => void): Promise<Completion | { failed: ProviderErrorCode }> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop);
  if (signal?.aborted) controller.abort();
  const lost = (): { failed: ProviderErrorCode } => ({ failed: signal?.aborted ? 'failed' : timedOut ? 'timeout' : 'offline' });
  try {
    const stream = !!onText;
    let res: Response;
    try {
      res = await fetchImpl(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        // No HTTP-Referer or X-Title: they would tell a third party which app sent the request.
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, stream }),
        signal: controller.signal,
      });
    } catch {
      return lost();
    }
    if (!res.ok) {
      let message = '';
      try {
        message = String(((await res.json()) as { error?: { message?: unknown } }).error?.message ?? '');
      } catch {
        // The body is not JSON; the status is enough.
      }
      return { failed: mapOpenRouterStatus(res.status, message) };
    }
    const out: Completion = { text: '', calls: [], finish: null, refusal: false, error: null, message: { role: 'assistant', content: null } };
    if (!stream || !res.body) {
      const json = (await res.json()) as { error?: Completion['error']; choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null; tool_calls?: OrToolCall[] } }[] };
      if (json.error) out.error = json.error;
      const choice = json.choices?.[0];
      out.finish = choice?.finish_reason ?? null;
      out.text = choice?.message?.content ?? '';
      out.refusal = !!choice?.message?.refusal;
      out.calls = (choice?.message?.tool_calls ?? []).map((c) => ({ id: c.id, name: c.function?.name ?? '', arguments: c.function?.arguments ?? '' }));
      if (out.text && onText) onText(out.text);
    } else {
      // Tool calls come in pieces: the first piece of each index has its id and name, the rest add to the arguments.
      const byIndex = new Map<number, { id: string; name: string; arguments: string }>();
      try {
        await readSse(res.body, (data) => {
          let chunk: { error?: Completion['error']; choices?: { finish_reason?: string | null; delta?: { content?: string | null; refusal?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[] };
          try {
            chunk = JSON.parse(data);
          } catch {
            return;
          }
          if (chunk.error) out.error = chunk.error;
          const choice = chunk.choices?.[0];
          if (!choice) return;
          // The usage chunk repeats the finish reason: the first one counts.
          if (choice.finish_reason && !out.finish) out.finish = choice.finish_reason;
          const delta = choice.delta;
          if (delta?.content) {
            out.text += delta.content;
            onText?.(delta.content);
          }
          if (delta?.refusal) out.refusal = true;
          for (const piece of delta?.tool_calls ?? []) {
            const i = piece.index ?? byIndex.size;
            const call = byIndex.get(i) ?? { id: '', name: '', arguments: '' };
            if (piece.id) call.id = piece.id;
            if (piece.function?.name) call.name += piece.function.name;
            if (piece.function?.arguments) call.arguments += piece.function.arguments;
            byIndex.set(i, call);
          }
        });
      } catch {
        return lost();
      }
      out.calls = [...byIndex.entries()].sort((a, b) => a[0] - b[0]).map(([i, c]) => ({ ...c, id: c.id || `call_${i + 1}` }));
    }
    out.message = {
      role: 'assistant',
      content: out.text || null,
      ...(out.calls.length ? { tool_calls: out.calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: c.arguments } })) } : {}),
    };
    return out;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Models have different output limits. With no limit from the caller, each model uses its own (a fixed one could be too big). */
const limit = (maxTokens: number | undefined) => (maxTokens ? { max_tokens: maxTokens } : {});

const errorCode = (e: Completion['error']): ProviderErrorCode => (typeof e?.code === 'number' ? mapOpenRouterStatus(e.code, e.message) : 'failed');

/**
 * The key is read from the key store at send time and never logged. `getModel` gives the model the songwriter
 * picked in Settings; both tiers use it.
 */
export function openRouterProvider(keys: Pick<KeyStore, 'get'>, getModel: () => string | null, fetchImpl: FetchFn = (url, init) => fetch(url, init)): ChatProvider & ToolProvider {
  const start = async () => {
    const key = await keys.get('openrouter');
    const model = getModel();
    return key && model ? { key, model } : null;
  };
  return {
    async send({ system, messages, signal, maxTokens, onText }): Promise<ProviderResult> {
      const auth = await start();
      if (!auth) return { ok: false, code: 'bad_key' };
      const r = await complete(fetchImpl, auth.key, { model: auth.model, ...limit(maxTokens), messages: [{ role: 'system', content: system }, ...messages] }, signal, onText);
      if ('failed' in r) return { ok: false, code: r.failed };
      if (r.error || r.finish === 'error') return { ok: false, code: errorCode(r.error) };
      if (r.refusal || r.finish === 'content_filter') return { ok: false, code: 'refused' };
      if (r.finish === 'length') return { ok: false, code: 'too_long' };
      return { ok: true, text: r.text };
    },
    async sendTools({ system, turns, tools, signal, maxTokens, onText }): Promise<ToolTurnResult> {
      const auth = await start();
      if (!auth) return { ok: false, code: 'bad_key' };
      const r = await complete(
        fetchImpl,
        auth.key,
        { model: auth.model, ...limit(maxTokens), messages: orMessages(system, turns), tools: toolDefs(tools), tool_choice: 'auto' },
        signal,
        onText,
      );
      if ('failed' in r) return { ok: false, code: r.failed };
      if (r.error || r.finish === 'error') return { ok: false, code: errorCode(r.error) };
      if (r.refusal || r.finish === 'content_filter') return { ok: true, text: r.text, toolCalls: [], stop: 'refused', raw: r.message };
      // A reply cut off by the token limit may hold half a tool call: run none of it.
      if (r.finish === 'length') return { ok: true, text: r.text, toolCalls: [], stop: 'too_long', raw: r.message };
      const toolCalls: ToolCall[] = r.calls.map((c) => ({ id: c.id, name: c.name, input: parseArguments(c.arguments) }));
      if (!toolCalls.length && !r.text && r.finish !== 'stop') return { ok: false, code: 'failed' };
      return { ok: true, text: r.text, toolCalls, stop: toolCalls.length ? 'tool_use' : 'end', raw: r.message };
    },
  };
}
