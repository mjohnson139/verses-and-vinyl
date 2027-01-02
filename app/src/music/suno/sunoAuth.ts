import { SUNO_MCP, SUNO_OAUTH, SUNO_SCOPES } from './config';
import type { SecretStore } from './secretStore';
import { base64Url, challengeOf } from './sha256';

/**
 * Sign-in to the songwriter's own Suno account (#242): OAuth with PKCE, as a public client. The app has no secret
 * and no server. The browser shows Suno's sign-in; a static page sends the one-time code back to the app; the app
 * swaps the code for a token. The code is useless without the verifier, which never leaves the keychain.
 */
export type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<Response>;

export type ConnectResult = 'connected' | 'denied' | 'failed' | 'offline' | 'expired' | 'ignored';

export interface SunoAuth {
  /** True when a sign-in is saved on this device. */
  isConnected(): boolean;
  subscribe(listener: () => void): () => void;
  /** Reads the keychain again. */
  load(): Promise<void>;
  /** Makes the address of Suno's sign-in page. Throws if Suno cannot be reached. */
  start(): Promise<string>;
  /** Handles the address that opened the app. 'ignored' when it is not a Suno sign-in that this app started. */
  finish(url: string): Promise<ConnectResult>;
  /** A token that is good now, or null when the songwriter must connect again. Throws when Suno cannot be reached. */
  token(opts?: { fresh?: boolean }): Promise<string | null>;
  disconnect(): Promise<void>;
}

const PENDING_MS = 15 * 60_000;
/** Renew this long before the end, so a token does not run out during a request. */
const EARLY_MS = 60_000;

const form = (fields: Record<string, string>) =>
  Object.entries(fields)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** The query of any address, app schemes included (React Native's URL does not read those well). */
export function queryOf(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const q = url.split('#')[0]!.split('?').slice(1).join('?');
  for (const part of q.split('&')) {
    if (!part) continue;
    const at = part.indexOf('=');
    try {
      const dec = (s: string) => decodeURIComponent(s.replace(/\+/g, ' '));
      out[dec(at < 0 ? part : part.slice(0, at))] = at < 0 ? '' : dec(part.slice(at + 1));
    } catch {
      // A damaged part is left out.
    }
  }
  return out;
}

function parse<T>(text: string | null): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function createSunoAuth(deps: {
  fetchImpl: FetchFn;
  secrets: SecretStore;
  /** Cryptographically random bytes. */
  random: (n: number) => Uint8Array;
  now: () => number;
  redirect: string;
  scheme: string;
}): SunoAuth {
  const { fetchImpl, secrets, random, now, redirect, scheme } = deps;
  let connected = false;
  // Goes up when the songwriter connects or disconnects, so a slow answer never brings an old sign-in back.
  let session = 0;
  // The state of the last answer taken, so two calls for one link use its code once.
  let taken = '';
  let renewing: Promise<string | null> | null = null;
  const listeners = new Set<() => void>();
  const setConnected = (on: boolean) => {
    if (on === connected) return;
    connected = on;
    listeners.forEach((l) => l());
  };

  const post = (url: string, type: string, body: string) =>
    fetchImpl(url, { method: 'POST', headers: { 'Content-Type': type, Accept: 'application/json' }, body });

  async function clientId(): Promise<string> {
    const saved = parse<{ id?: string; redirect?: string }>(await secrets.get('client'));
    if (saved?.id && saved.redirect === redirect) return saved.id;
    const res = await post(
      SUNO_OAUTH.register,
      'application/json',
      JSON.stringify({
        client_name: 'Verses & Vinyl',
        redirect_uris: [redirect],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    );
    if (!res.ok) throw new Error(`Suno refused the registration (${res.status})`);
    const id = ((await res.json()) as { client_id?: unknown }).client_id;
    if (typeof id !== 'string' || !id) throw new Error('Suno gave no client id');
    await secrets.set('client', JSON.stringify({ id, redirect }));
    return id;
  }

  async function save(body: unknown, oldRefresh?: string): Promise<string | null> {
    const t = body as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown } | null;
    if (typeof t?.access_token !== 'string' || !t.access_token) return null;
    const refresh = typeof t.refresh_token === 'string' && t.refresh_token ? t.refresh_token : oldRefresh;
    // The renewal token first: Suno may accept each one only once, so losing a new one would sign the songwriter out.
    if (refresh) await secrets.set('refresh', refresh);
    const seconds = typeof t.expires_in === 'number' && t.expires_in > 0 ? t.expires_in : 3600;
    await secrets.set('access', JSON.stringify({ token: t.access_token, until: now() + seconds * 1000 }));
    return t.access_token;
  }

  async function forget() {
    session++;
    await Promise.all([secrets.remove('access'), secrets.remove('refresh'), secrets.remove('pending')]);
    setConnected(false);
  }

  async function renew(): Promise<string | null> {
    const mine = session;
    const refresh = await secrets.get('refresh');
    const client = parse<{ id?: string }>(await secrets.get('client'));
    if (!refresh || !client?.id) {
      await forget();
      return null;
    }
    const res = await post(SUNO_OAUTH.token, 'application/x-www-form-urlencoded', form({ grant_type: 'refresh_token', refresh_token: refresh, client_id: client.id, resource: SUNO_MCP }));
    if (mine !== session) return null;
    if (res.status === 400 || res.status === 401) {
      await forget();
      return null;
    }
    if (!res.ok) throw new Error(`Suno could not renew the sign-in (${res.status})`);
    const body = (await res.json()) as unknown;
    if (mine !== session) return null;
    return save(body, refresh);
  }

  return {
    isConnected: () => connected,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async load() {
      const mine = session;
      const has = !!(await secrets.get('access')) || !!(await secrets.get('refresh'));
      if (mine === session) setConnected(has);
    },
    async start() {
      // The last sign-in never came back. Suno may not know this app's registration any more, so make a new one.
      if (await secrets.get('pending')) await secrets.remove('client');
      const id = await clientId();
      const verifier = base64Url(random(32));
      const state = base64Url(random(24));
      await secrets.set('pending', JSON.stringify({ verifier, state, at: now() }));
      return `${SUNO_OAUTH.authorize}?${form({
        response_type: 'code',
        client_id: id,
        redirect_uri: redirect,
        scope: SUNO_SCOPES,
        state,
        code_challenge: challengeOf(verifier),
        code_challenge_method: 'S256',
        resource: SUNO_MCP,
      })}`;
    },
    async finish(url) {
      if (!url.startsWith(`${scheme}://suno`)) return 'ignored';
      const q = queryOf(url);
      const pending = parse<{ verifier: string; state: string; at: number }>(await secrets.get('pending'));
      // Another app could open this address. Only the answer to the sign-in this app started counts.
      if (!pending || !q.state || q.state !== pending.state) return 'ignored';
      if (q.iss && q.iss !== SUNO_OAUTH.issuer) return 'ignored';
      // One answer for each sign-in.
      if (taken === q.state) return 'ignored';
      taken = q.state;
      await secrets.remove('pending');
      if (now() - pending.at > PENDING_MS) return 'expired';
      if (q.error) return q.error === 'access_denied' ? 'denied' : 'failed';
      const client = parse<{ id?: string }>(await secrets.get('client'));
      if (!q.code || !client?.id) return 'failed';
      const mine = ++session;
      let res: Response;
      try {
        res = await post(
          SUNO_OAUTH.token,
          'application/x-www-form-urlencoded',
          form({ grant_type: 'authorization_code', code: q.code, redirect_uri: redirect, client_id: client.id, code_verifier: pending.verifier, resource: SUNO_MCP }),
        );
      } catch {
        return 'offline';
      }
      if (!res.ok) await secrets.remove('client');
      if (!res.ok || mine !== session) return 'failed';
      try {
        if (!(await save(await res.json()))) return 'failed';
      } catch {
        return 'failed';
      }
      setConnected(true);
      return 'connected';
    },
    async token(opts) {
      const access = parse<{ token: string; until: number }>(await secrets.get('access'));
      if (access && !opts?.fresh && access.until - EARLY_MS > now()) return access.token;
      // One renewal at a time: two at once would use the same renewal token twice.
      renewing ??= renew().finally(() => {
        renewing = null;
      });
      return renewing;
    },
    async disconnect() {
      const refresh = await secrets.get('refresh');
      const client = parse<{ id?: string }>(await secrets.get('client'));
      await forget();
      // Ask Suno to end the access too. The sign-in is gone from this device either way.
      if (refresh && client?.id) {
        await post(SUNO_OAUTH.revoke, 'application/x-www-form-urlencoded', form({ token: refresh, token_type_hint: 'refresh_token', client_id: client.id })).catch(() => undefined);
      }
    },
  };
}
