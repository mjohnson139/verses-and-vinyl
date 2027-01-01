import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SUNO_OAUTH } from '../config';
import { base64Url, challengeOf, sha256 } from '../sha256';
import { queryOf } from '../sunoAuth';
import { fakeSuno } from './fakeSuno';

describe('sha256 and PKCE', () => {
  it('agrees with Node at each block edge, and with the RFC 7636 example', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 200]) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 31) % 256);
      expect(base64Url(sha256(b))).toBe(createHash('sha256').update(b).digest('base64url'));
    }
    expect(challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
});

describe('Suno sign-in (#242)', () => {
  it('registers once as a public client, and sends the challenge but not the verifier to the browser', async () => {
    const f = fakeSuno();
    const url = await f.auth.start();
    const q = queryOf(url);
    const { verifier } = JSON.parse((await f.secrets.get('pending'))!) as { verifier: string };
    expect(url.startsWith(SUNO_OAUTH.authorize)).toBe(true);
    expect(q).toMatchObject({ response_type: 'code', client_id: 'client-1', code_challenge_method: 'S256', code_challenge: challengeOf(verifier), redirect_uri: 'https://page.example/suno/preview' });
    expect(url).not.toContain(verifier);
    await f.auth.finish(`vv-test://suno?code=a&state=${q.state}`);
    await f.auth.start();
    const registered = () => f.log.filter((l) => l.url === SUNO_OAUTH.register).length;
    expect(registered()).toBe(1);
    // That one never came back, so the next one registers again.
    await f.auth.start();
    expect(registered()).toBe(2);
    expect(JSON.parse(f.log[0]!.body)).toMatchObject({ token_endpoint_auth_method: 'none' });
  });

  it('connects, sends the verifier with the code, and tells listeners', async () => {
    const f = fakeSuno();
    let told = 0;
    f.auth.subscribe(() => told++);
    expect(await f.connect()).toBe('connected');
    expect(told).toBe(1);
    expect(f.auth.isConnected()).toBe(true);
    expect(queryOf(`?${f.log.at(-1)!.body}`)).toMatchObject({ grant_type: 'authorization_code', code: 'abc' });
    expect(queryOf(`?${f.log.at(-1)!.body}`).code_verifier).toHaveLength(43);
    const again = f.make();
    await again.load();
    expect(again.isConnected()).toBe(true);
  });

  it('ignores a link it did not ask for: other scheme, no sign-in, wrong state, wrong issuer, used twice', async () => {
    const f = fakeSuno();
    expect(await f.auth.finish('vv-test://suno?code=a&state=b')).toBe('ignored');
    const { state } = queryOf(await f.auth.start());
    const sent = f.log.length;
    expect(await f.auth.finish(`other://suno?code=a&state=${state}`)).toBe('ignored');
    expect(await f.auth.finish('vv-test://suno?code=a&state=wrong')).toBe('ignored');
    expect(await f.auth.finish('vv-test://suno?code=a')).toBe('ignored');
    expect(await f.auth.finish(`vv-test://suno?code=a&state=${state}&iss=https%3A%2F%2Fevil.example`)).toBe('ignored');
    expect(f.log).toHaveLength(sent);
    // The same link two times at once: the code is used once.
    const link = `vv-test://suno?code=a&state=${state}`;
    expect((await Promise.all([f.auth.finish(link), f.auth.finish(link)])).sort()).toEqual(['connected', 'ignored']);
    expect(f.auth.isConnected()).toBe(true);
    expect(await f.auth.finish(`vv-test://suno?code=a&state=${state}`)).toBe('ignored');
  });

  it('says denied, expired, offline and failed, and is not connected after any of them', async () => {
    const f = fakeSuno();
    const start = async () => queryOf(await f.auth.start()).state;
    expect(await f.auth.finish(`vv-test://suno?error=access_denied&state=${await start()}`)).toBe('denied');
    const late = await start();
    f.s.now += 16 * 60_000;
    expect(await f.auth.finish(`vv-test://suno?code=a&state=${late}`)).toBe('expired');
    const off = await start();
    f.s.offline = true;
    expect(await f.auth.finish(`vv-test://suno?code=a&state=${off}`)).toBe('offline');
    f.s.offline = false;
    f.s.tokenStatus = 400;
    expect(await f.auth.finish(`vv-test://suno?code=a&state=${await start()}`)).toBe('failed');
    expect(f.auth.isConnected()).toBe(false);
  });

  it('renews an old token once for two askers, and keeps the new renewal token', async () => {
    const f = fakeSuno();
    await f.connect();
    expect(await f.auth.token()).toBe('access-1');
    f.s.now += 3600_000;
    const before = f.log.length;
    expect(await Promise.all([f.auth.token(), f.auth.token()])).toEqual(['access-2', 'access-2']);
    expect(f.log.length - before).toBe(1);
    f.s.now += 3600_000;
    expect(await f.auth.token()).toBe('access-3');
  });

  it('stays connected when a renewal fails offline or at Suno, and signs out only when Suno refuses it', async () => {
    const f = fakeSuno();
    await f.connect();
    f.s.now += 3600_000;
    f.s.offline = true;
    await expect(f.auth.token()).rejects.toThrow();
    f.s.offline = false;
    f.s.tokenStatus = 503;
    await expect(f.auth.token()).rejects.toThrow();
    expect(f.auth.isConnected()).toBe(true);
    f.s.tokenStatus = 400;
    expect(await f.auth.token()).toBeNull();
    expect(f.auth.isConnected()).toBe(false);
  });

  it('Disconnect removes the sign-in from the device, also offline, and asks Suno to end it', async () => {
    const f = fakeSuno();
    await f.connect();
    await f.auth.disconnect();
    expect(f.log.at(-1)).toMatchObject({ url: SUNO_OAUTH.revoke });
    await f.connect();
    f.s.offline = true;
    await f.auth.disconnect();
    for (const n of ['access', 'refresh', 'pending'] as const) expect(await f.secrets.get(n)).toBeNull();
    expect(f.auth.isConnected()).toBe(false);
  });

  it('a renewal that ends after Disconnect does not bring the sign-in back', async () => {
    const f = fakeSuno();
    await f.connect();
    f.s.now += 3600_000;
    const slow = f.auth.token();
    const gone = f.auth.disconnect();
    await Promise.all([slow.catch(() => null), gone]);
    expect(await f.secrets.get('access')).toBeNull();
    expect(await f.secrets.get('refresh')).toBeNull();
  });
});
