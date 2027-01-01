import { describe, expect, it } from 'vitest';
import { isSunoFile } from '../config';
import { SunoError } from '../sunoClient';
import { askDownload, balance, createTakes, fetchFile, madeIds, parseClip, sunoMessage, waitForTakes } from '../sunoSongs';
import { fakeSuno, ToolError } from './fakeSuno';
import type { Tool } from './fakeSuno';

const request = { title: 'Crown', style: 'folk', lyrics: '[Verse]\nla', instrumental: false };
async function ready(tools: Record<string, Tool>) {
  const f = fakeSuno(tools);
  await f.connect();
  return f;
}
const err = async (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as SunoError);

describe('Suno client and songs (#242)', () => {
  it('one call makes one create request with the song and the key, and gives two takes', async () => {
    const f = await ready({ 'audio-create': () => ({ clip_ids: ['a', 'b'] }) });
    expect(await createTakes(f.client, request, 'k1')).toEqual(['a', 'b']);
    expect(f.calls).toEqual([{ tool: 'audio-create', args: { ...request, idempotency_key: 'k1' } }]);
  });

  it('reads an event stream too', async () => {
    const f = await ready({ 'audio-create': () => ({ clips: [{ id: 'a' }, { id: 'b' }] }) });
    f.s.sse = true;
    expect(await createTakes(f.client, request, 'k1')).toEqual(['a', 'b']);
  });

  it('never sends a create again by itself after a server error, and marks the result unknown', async () => {
    const f = await ready({ 'audio-create': () => new Response('', { status: 502 }) });
    expect(await err(createTakes(f.client, request, 'k1'))).toMatchObject({ unknown: true });
    expect(f.calls).toHaveLength(1);
  });

  it('marks an answer with no song unknown, and a clear refusal not unknown', async () => {
    const f = await ready({ 'audio-create': () => ({ ok: true }) });
    expect(await err(createTakes(f.client, request, 'k1'))).toMatchObject({ unknown: true });
    const g = await ready({ 'audio-create': () => new ToolError({ code: 'insufficient_credits', error: 'No credits' }) });
    expect(await err(createTakes(g.client, request, 'k1'))).toMatchObject({ code: 'no_credits', unknown: false });
  });

  it('when Suno ends the token early, renews it once and the call is done once', async () => {
    const f = await ready({ 'account-usage': () => ({ suno_account: { credits_remaining: 50, download_credits_remaining: 3 } }) });
    expect(await balance(f.client)).toEqual({ credits: 50, downloads: 3 });
    f.s.good = 'changed';
    expect(await balance(f.client)).toEqual({ credits: 50, downloads: 3 });
    expect(f.calls).toHaveLength(2);
  });

  it('offline before the create is not an unknown result', async () => {
    const f = await ready({});
    f.s.offline = true;
    expect(await err(createTakes(f.client, request, 'k'))).toMatchObject({ code: 'offline', unknown: false });
  });

  it('reads each state, and drops a bad id or a link to another site', async () => {
    expect(parseClip({ id: 'a', status: 'queued' })).toEqual({ clipId: 'a', status: 'making' });
    expect(parseClip({ id: 'a', status: 'complete', song_url: 'https://suno.com/song/a', metadata: { duration: 181.2 } })).toEqual({ clipId: 'a', status: 'ready', url: 'https://suno.com/song/a', duration: 181.2 });
    expect(parseClip({ id: 'a', status: 'error', error: { message: 'bad words' } })).toMatchObject({ status: 'failed', error: 'bad words' });
    expect(parseClip({ id: 'a', status: 'streaming', song_url: 'https://suno.com.evil.example/x' })).toEqual({ clipId: 'a', status: 'playable' });
    expect(parseClip({ id: '../x' })).toBeNull();
    expect(madeIds({ clip_ids: ['a', 'a', '../b', 3] })).toEqual(['a']);
    const f = await ready({ 'audio-wait': () => ({ id: 'a', status: 'complete', clips: [{ id: 'a', status: 'complete' }, { id: 'z', status: 'complete' }] }) });
    expect(await waitForTakes(f.client, ['a', 'b'], 'complete')).toEqual([{ clipId: 'a', status: 'ready' }]);
  });

  it('asks before a download credit, and takes a file only from Suno', async () => {
    const f = await ready({ 'audio-download': (a) => (a.confirm ? { url: 'https://cdn1.suno.ai/a.mp3' } : { status: 'requires_credit' }) });
    expect(await askDownload(f.client, 'a', false)).toEqual({ kind: 'ask' });
    expect(await askDownload(f.client, 'a', true)).toEqual({ kind: 'url', url: 'https://cdn1.suno.ai/a.mp3' });
    expect(f.calls.map((c) => c.args.confirm)).toEqual([false, true]);
    const g = await ready({ 'audio-download': () => ({ url: 'https://evil.example/a.mp3' }) });
    expect(await err(askDownload(g.client, 'a', true))).toMatchObject({ code: 'failed' });
    for (const bad of ['http://cdn1.suno.ai/a', 'https://suno.ai.evil.example/a', 'https://evilsuno.ai/a', 'https://a@evil.example/suno.ai/']) expect(isSunoFile(bad)).toBe(false);
  });

  it('keeps only real audio', async () => {
    const mp3 = new Uint8Array(3000).fill(1);
    mp3.set([0x49, 0x44, 0x33]);
    expect(await fetchFile(async () => new Response(mp3), 'u')).toMatchObject({ ext: 'mp3' });
    expect(await err(fetchFile(async () => new Response('<html>'.repeat(500)), 'u'))).toMatchObject({ code: 'failed' });
    expect(await err(fetchFile(async () => Promise.reject(new TypeError('x')), 'u'))).toMatchObject({ code: 'offline' });
  });

  it('has words for each error, with no code names', () => {
    for (const c of ['signed_out', 'offline', 'no_credits', 'not_on_plan', 'refused', 'rate_limited', 'not_found', 'failed'] as const) expect(sunoMessage(new SunoError(c))).not.toContain('_');
  });
});
