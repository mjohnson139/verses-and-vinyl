import type { KeyTestResult } from './anthropic';
import { OPENROUTER_BASE_URL } from './openRouterProvider';

/** What Settings shows for a key test with OpenRouter. */
export const OPENROUTER_KEY_TEST_MESSAGES: Record<KeyTestResult, string> = {
  works: 'Key works.',
  rejected: 'OpenRouter did not accept this key.',
  offline: 'No connection. Try again when you are online.',
  unavailable: 'OpenRouter is not answering. Try again later.',
};

type FetchLike = (url: string, init: { method: string; headers: Record<string, string> }) => Promise<{ status: number; json(): Promise<unknown> }>;

/** The "Test" button: reads the key's own record. It runs no model and costs nothing. */
export async function testOpenRouterKey(key: string, doFetch: FetchLike = globalThis.fetch as unknown as FetchLike): Promise<KeyTestResult> {
  let status: number;
  try {
    status = (await doFetch(`${OPENROUTER_BASE_URL}/key`, { method: 'GET', headers: { Authorization: `Bearer ${key}` } })).status;
  } catch {
    return 'offline';
  }
  if (status === 200) return 'works';
  return status === 401 || status === 403 ? 'rejected' : 'unavailable';
}

/** One model in the picker. Prices are dollars for a million tokens. */
export interface OrModel {
  id: string;
  name: string;
  company: string;
  priceIn: number;
  priceOut: number;
}

interface RawModel {
  id?: unknown;
  name?: unknown;
  pricing?: { prompt?: unknown; completion?: unknown };
  supported_parameters?: unknown;
  expiration_date?: unknown;
}

const perMillion = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1_000_000 * 100) / 100 : NaN;
};

/**
 * The picker's list (spike #163): models that take tools and a tool choice, without variants (an id with ":", such
 * as ":free" or ":batch"), without models past their end date, and without a price we cannot read. Sorted by
 * company, then name.
 */
export function pickerModels(data: unknown, now: Date = new Date()): OrModel[] {
  const list = (data as { data?: unknown } | null)?.data;
  if (!Array.isArray(list)) return [];
  const out: OrModel[] = [];
  for (const m of list as RawModel[]) {
    if (typeof m?.id !== 'string' || !m.id.includes('/') || m.id.includes(':')) continue;
    const params = Array.isArray(m.supported_parameters) ? m.supported_parameters : [];
    if (!params.includes('tools') || !params.includes('tool_choice')) continue;
    if (typeof m.expiration_date === 'string' && new Date(m.expiration_date).getTime() <= now.getTime()) continue;
    const priceIn = perMillion(m.pricing?.prompt);
    const priceOut = perMillion(m.pricing?.completion);
    if (Number.isNaN(priceIn) || Number.isNaN(priceOut)) continue;
    const name = typeof m.name === 'string' && m.name.trim() ? m.name.trim() : m.id;
    out.push({ id: m.id, name, company: m.id.split('/')[0]!, priceIn, priceOut });
  }
  return out.sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name));
}

/** Lowercase words of the search must all be in the model's name, id or company. */
export function filterModels(models: OrModel[], search: string): OrModel[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return models;
  return models.filter((m) => {
    const hay = `${m.name} ${m.id} ${m.company}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export const priceLabel = (m: OrModel) => (m.priceIn === 0 && m.priceOut === 0 ? 'Free' : `$${m.priceIn} in · $${m.priceOut} out per million tokens`);

/**
 * Loads the picker's list. Only from Settings, on the songwriter's tap, with the helper on and OpenRouter picked
 * (the host rule, epic #162 R3). No key is sent: the list is public.
 */
export async function loadModels(doFetch: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }> = (url) => fetch(url)): Promise<OrModel[] | null> {
  try {
    const res = await doFetch(`${OPENROUTER_BASE_URL}/models?supported_parameters=tools`);
    if (!res.ok) return null;
    return pickerModels(await res.json());
  } catch {
    return null;
  }
}
