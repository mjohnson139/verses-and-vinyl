import { createSseParser } from '../../helper/sse';
import { SUNO_MCP } from './config';
import type { FetchFn, SunoAuth } from './sunoAuth';

/**
 * A small client for Suno's MCP server (#242): it calls one tool and reads the answer. No AI model and no chat is
 * between the app and Suno. Streamable HTTP: each message is one POST, answered as JSON or as server-sent events.
 */
export type SunoErrorCode = 'signed_out' | 'offline' | 'no_credits' | 'not_on_plan' | 'refused' | 'rate_limited' | 'not_found' | 'failed';

export class SunoError extends Error {
  constructor(
    readonly code: SunoErrorCode,
    /** Suno's own words, when it gave some. */
    readonly detail = '',
    /** False when Suno gave a clear answer. True when the request may have been done (the connection broke). */
    readonly unknown = false,
  ) {
    super(detail || code);
  }
}

export interface SunoClient {
  call(tool: string, args: Record<string, unknown>, opts?: { timeoutMs?: number }): Promise<Record<string, unknown>>;
}

const PROTOCOL = '2025-06-18';
const TIMEOUT_MS = 75_000;

interface Rpc {
  id?: unknown;
  result?: { isError?: boolean; structuredContent?: unknown; content?: { type?: string; text?: string }[] };
  error?: { message?: string };
}

/** Suno's error names to what the app says. */
export function sunoErrorOf(body: unknown, text: string): SunoError {
  const x = (body ?? {}) as { code?: unknown; reason?: unknown; error?: unknown };
  const names = [x.reason, x.code].filter((n): n is string => typeof n === 'string');
  const detail = (typeof x.error === 'string' ? x.error : text).slice(0, 300);
  const has = (...list: string[]) => names.some((n) => list.includes(n));
  if (has('insufficient_credits', 'quota_exhausted')) return new SunoError('no_credits', detail);
  if (has('feature_not_on_plan', 'plan_required', 'trial_restricted')) return new SunoError('not_on_plan', detail);
  if (has('rate_limited', 'quota_exceeded', 'daily_limit_exceeded', 'concurrency_limit_exceeded')) return new SunoError('rate_limited', detail);
  if (has('unauthorized')) return new SunoError('signed_out', detail);
  if (has('not_found', 'invalid_asset')) return new SunoError('not_found', detail);
  if (has('invalid_request', 'forbidden', 'no_permission')) return new SunoError('refused', detail);
  return new SunoError('failed', detail);
}

/** The answer with our id, from a JSON body or from an event stream. */
export function readRpc(text: string, id: number): Rpc | null {
  const found: Rpc[] = [];
  const take = (data: string) => {
    try {
      const x = JSON.parse(data) as Rpc | Rpc[];
      for (const m of Array.isArray(x) ? x : [x]) if (m && m.id === id && (m.result || m.error)) found.push(m);
    } catch {
      // Not a message.
    }
  };
  take(text);
  if (!found.length) {
    const parser = createSseParser(take);
    parser.push(text);
    parser.end();
  }
  return found[0] ?? null;
}

export function createSunoClient(deps: { fetchImpl: FetchFn; auth: Pick<SunoAuth, 'token'>; version: string }): SunoClient {
  const { fetchImpl, auth, version } = deps;
  let sessionId: string | null = null;
  let opened = false;
  let openedFor = '';
  let nextId = 1;

  async function send(token: string, body: object, timeoutMs: number): Promise<{ res: Response; text: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      };
      if (opened) headers['MCP-Protocol-Version'] = PROTOCOL;
      if (sessionId) headers['Mcp-Session-Id'] = sessionId;
      const res = await fetchImpl(SUNO_MCP, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
      return { res, text: await res.text() };
    } catch {
      throw new SunoError('offline', '', true);
    } finally {
      clearTimeout(timer);
    }
  }

  async function open(token: string): Promise<boolean> {
    opened = false;
    sessionId = null;
    const id = nextId++;
    const { res, text } = await send(
      token,
      { jsonrpc: '2.0', id, method: 'initialize', params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'Verses & Vinyl', version } } },
      20_000,
    );
    if (res.status === 401) return false;
    if (!res.ok || !readRpc(text, id)?.result) throw new SunoError('failed', `Suno did not open (${res.status})`);
    sessionId = res.headers.get('mcp-session-id');
    opened = true;
    openedFor = token;
    await send(token, { jsonrpc: '2.0', method: 'notifications/initialized' }, 20_000);
    return true;
  }

  async function getToken(fresh: boolean): Promise<string> {
    let t: string | null;
    try {
      t = await auth.token({ fresh });
    } catch {
      throw new SunoError('offline');
    }
    if (!t) throw new SunoError('signed_out');
    return t;
  }

  return {
    async call(tool, args, opts) {
      let token = await getToken(false);
      // At most two tries. The second comes only after an answer that says the first was not done:
      // 401 (the token ran out) or 404 (the session ran out).
      for (let attempt = 0; ; attempt++) {
        const last = attempt > 0;
        if (!opened || openedFor !== token) {
          let ok: boolean;
          try {
            ok = await open(token);
          } catch (e) {
            // Opening makes nothing, so a broken connection here is never an unknown result.
            throw e instanceof SunoError ? new SunoError(e.code, e.detail) : e;
          }
          if (!ok) {
            if (last) throw new SunoError('signed_out');
            token = await getToken(true);
            continue;
          }
        }
        const id = nextId++;
        const { res, text } = await send(token, { jsonrpc: '2.0', id, method: 'tools/call', params: { name: tool, arguments: args } }, opts?.timeoutMs ?? TIMEOUT_MS);
        if (res.status === 401) {
          opened = false;
          if (last) throw new SunoError('signed_out');
          token = await getToken(true);
          continue;
        }
        if (res.status === 404 && sessionId && !last) {
          opened = false;
          continue;
        }
        if (res.status === 429) throw new SunoError('rate_limited');
        if (res.status >= 500) throw new SunoError('failed', `Suno error ${res.status}`, true);
        if (!res.ok) throw new SunoError('failed', `Suno error ${res.status}`);
        const answer = readRpc(text, id);
        if (!answer) throw new SunoError('offline', '', true);
        if (answer.error) throw new SunoError('failed', answer.error.message ?? '');
        const r = answer.result!;
        const words = r.content?.find((c) => c.type === 'text')?.text ?? '';
        let body: unknown = r.structuredContent;
        if (!body) {
          try {
            body = JSON.parse(words);
          } catch {
            body = null;
          }
        }
        if (r.isError) throw sunoErrorOf(body, words);
        if (!body || typeof body !== 'object') throw new SunoError('failed', words.slice(0, 300), true);
        return body as Record<string, unknown>;
      }
    },
  };
}
