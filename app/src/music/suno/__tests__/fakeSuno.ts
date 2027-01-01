import { SUNO_MCP, SUNO_OAUTH } from '../config';
import { createMemorySecretStore } from '../secretStore';
import { createSunoAuth, queryOf } from '../sunoAuth';
import type { FetchFn } from '../sunoAuth';
import { createSunoClient } from '../sunoClient';

/** A fake Suno: the sign-in, and the MCP server. `tools` answers each tool call. */
export type Tool = (args: Record<string, unknown>) => unknown;
export class ToolError {
  constructor(readonly body: unknown) {}
}
const json = (x: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export function fakeSuno(tools: Record<string, Tool> = {}) {
  const log: { url: string; headers: Record<string, string>; body: string }[] = [];
  const calls: { tool: string; args: Record<string, unknown> }[] = [];
  const s = { now: 1_000_000, good: '', refresh: '', n: 0, sse: false, tokenStatus: 200, offline: false, rotate: true };
  const issue = () => {
    s.n++;
    s.good = `access-${s.n}`;
    if (s.rotate || !s.refresh) s.refresh = `refresh-${s.n}`;
    return json({ access_token: s.good, refresh_token: s.refresh, expires_in: 3600 });
  };
  const fetchImpl: FetchFn = async (url, init) => {
    log.push({ url, headers: init.headers, body: init.body ?? '' });
    if (s.offline) throw new TypeError('Network request failed');
    if (url === SUNO_OAUTH.register) return json({ client_id: 'client-1' }, 201);
    if (url === SUNO_OAUTH.revoke) return json({});
    if (url === SUNO_OAUTH.token) {
      if (s.tokenStatus !== 200) return json({ error: 'x' }, s.tokenStatus);
      const q = queryOf(`?${init.body}`);
      if (q.grant_type === 'refresh_token' && q.refresh_token !== s.refresh) return json({ error: 'invalid_grant' }, 400);
      return issue();
    }
    if (url !== SUNO_MCP) return json({}, 404);
    if (init.headers.Authorization !== `Bearer ${s.good}`) return json({}, 401);
    const m = JSON.parse(init.body!) as { id?: number; method: string; params: { name: string; arguments: Record<string, unknown> } };
    if (m.method === 'initialize') return json({ jsonrpc: '2.0', id: m.id, result: {} }, 200, { 'mcp-session-id': 'sess' });
    if (m.id === undefined) return new Response(null, { status: 202 });
    calls.push({ tool: m.params.name, args: m.params.arguments });
    const a = tools[m.params.name]!(m.params.arguments);
    if (a instanceof Response) return a;
    const result = a instanceof ToolError ? { isError: true, structuredContent: a.body, content: [] } : { structuredContent: a };
    const msg = { jsonrpc: '2.0', id: m.id, result };
    return s.sse ? new Response(`event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: ${JSON.stringify(msg)}\n\n`, { status: 200 }) : json(msg);
  };
  const secrets = createMemorySecretStore();
  let seed = 0;
  const make = () =>
    createSunoAuth({
      fetchImpl,
      secrets,
      random: (n) => Uint8Array.from({ length: n }, () => (seed = (seed * 7 + 13) % 256)),
      now: () => s.now,
      redirect: 'https://page.example/suno/preview',
      scheme: 'vv-test',
    });
  const auth = make();
  const connect = async () => {
    const q = queryOf(await auth.start());
    return auth.finish(`vv-test://suno?code=abc&state=${q.state}`);
  };
  return { s, log, calls, secrets, auth, make, connect, client: createSunoClient({ fetchImpl, auth, version: '1' }) };
}
