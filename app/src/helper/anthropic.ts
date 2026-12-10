export type KeyTestResult = 'works' | 'rejected' | 'offline' | 'unavailable';

export const KEY_TEST_MESSAGES: Record<KeyTestResult, string> = {
  works: 'Key works.',
  rejected: 'Anthropic did not accept this key.',
  offline: 'No connection. Try again when you are online.',
  unavailable: 'Anthropic is not answering. Try again later.',
};

type FetchLike = (url: string, init: { method: string; headers: Record<string, string> }) => Promise<{ status: number }>;

export const MODELS_URL = 'https://api.anthropic.com/v1/models?limit=1';

/**
 * The "Test" button: lists one model. It runs no model and costs nothing.
 * `browser` adds the header the web build needs (tests only). The key is sent
 * to api.anthropic.com in a header and goes nowhere else.
 */
export async function testAnthropicKey(key: string, options: { fetch?: FetchLike; browser?: boolean } = {}): Promise<KeyTestResult> {
  const doFetch = options.fetch ?? (globalThis.fetch as unknown as FetchLike);
  const headers: Record<string, string> = { 'x-api-key': key, 'anthropic-version': '2023-06-01' };
  if (options.browser) headers['anthropic-dangerous-direct-browser-access'] = 'true';
  let status: number;
  try {
    status = (await doFetch(MODELS_URL, { method: 'GET', headers })).status;
  } catch {
    return 'offline';
  }
  if (status === 200) return 'works';
  return status === 401 ? 'rejected' : 'unavailable';
}
