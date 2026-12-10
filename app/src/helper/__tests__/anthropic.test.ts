import { describe, expect, it } from 'vitest';
import { KEY_TEST_MESSAGES, MODELS_URL, testAnthropicKey } from '../anthropic';

const answer = (status: number) => async () => ({ status });

describe('testAnthropicKey', () => {
  it('maps the answers', async () => {
    expect(await testAnthropicKey('k', { fetch: answer(200) })).toBe('works');
    expect(await testAnthropicKey('k', { fetch: answer(401) })).toBe('rejected');
    expect(await testAnthropicKey('k', { fetch: answer(500) })).toBe('unavailable');
    expect(await testAnthropicKey('k', { fetch: answer(429) })).toBe('unavailable');
    expect(await testAnthropicKey('k', { fetch: async () => Promise.reject(new TypeError('Network request failed')) })).toBe('offline');
  });

  it('asks the model list, with the key and version headers, and nothing else', async () => {
    const calls: { url: string; init: { method: string; headers: Record<string, string> } }[] = [];
    await testAnthropicKey('sk-test', { fetch: async (url, init) => (calls.push({ url, init }), { status: 200 }) });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(MODELS_URL);
    expect(MODELS_URL).toBe('https://api.anthropic.com/v1/models?limit=1');
    expect(calls[0].init).toEqual({ method: 'GET', headers: { 'x-api-key': 'sk-test', 'anthropic-version': '2023-06-01' } });
  });

  it('adds the browser header on web only', async () => {
    let headers: Record<string, string> = {};
    await testAnthropicKey('k', { browser: true, fetch: async (_u, init) => ((headers = init.headers), { status: 200 }) });
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
  });

  it('says what happened in plain words, without the key', () => {
    expect(KEY_TEST_MESSAGES).toEqual({
      works: 'Key works.',
      rejected: 'Anthropic did not accept this key.',
      offline: 'No connection. Try again when you are online.',
      unavailable: 'Anthropic is not answering. Try again later.',
    });
  });
});
