import type { SunoRequest } from '@verses-and-vinyl/domain';
import { sniffAudio } from '../lyria';
import { isSunoFile, isSunoPage } from './config';
import { SunoError } from './sunoClient';
import type { SunoClient } from './sunoClient';

/** What the app does with Suno: make takes, see how they are, and keep one as a file. */
export type TakeStatus = 'making' | 'playable' | 'ready' | 'failed';

export interface SunoClip {
  clipId: string;
  status: TakeStatus;
  url?: string;
  /** Seconds. */
  duration?: number;
  /** Why Suno failed, in its own words. */
  error?: string;
}

const CLIP_ID = /^[\w-]{1,80}$/;
const text = (x: unknown): string | undefined => (typeof x === 'string' && x ? x : undefined);

/** One clip from Suno's answer, or null when it has no usable id. */
export function parseClip(x: unknown): SunoClip | null {
  const c = x as { id?: unknown; status?: unknown; song_url?: unknown; error?: unknown; metadata?: { duration?: unknown } } | null;
  if (typeof c?.id !== 'string' || !CLIP_ID.test(c.id)) return null;
  const status: TakeStatus = c.status === 'complete' ? 'ready' : c.status === 'streaming' ? 'playable' : c.status === 'error' ? 'failed' : 'making';
  const out: SunoClip = { clipId: c.id, status };
  const url = text(c.song_url);
  if (url && isSunoPage(url)) out.url = url;
  const d = c.metadata?.duration;
  if (typeof d === 'number' && d > 0) out.duration = d;
  const why = typeof c.error === 'string' ? c.error : text((c.error as { message?: unknown } | null)?.message);
  if (status === 'failed' && why) out.error = why.slice(0, 200);
  return out;
}

/** The ids of the songs a create call made. Suno makes two for each call. */
export function madeIds(body: Record<string, unknown>): string[] {
  const list = Array.isArray(body.clip_ids) ? body.clip_ids : Array.isArray(body.clips) ? body.clips.map((c) => (c as { id?: unknown } | null)?.id) : [body.id];
  return [...new Set(list.filter((i): i is string => typeof i === 'string' && CLIP_ID.test(i)))];
}

/**
 * Sends one create call. `key` is made for each confirmed tap. When the result is unknown (the connection broke),
 * send the same request with the same key: Suno gives the first result back and does not charge again.
 */
export async function createTakes(client: SunoClient, request: SunoRequest, key: string): Promise<string[]> {
  const ids = madeIds(await client.call('audio-create', { ...request, idempotency_key: key }));
  if (!ids.length) throw new SunoError('failed', 'Suno gave no song', true);
  return ids;
}

/** Waits at Suno (about 50 seconds at most) until the takes change. Costs nothing. */
export async function waitForTakes(client: SunoClient, ids: readonly string[], until: 'playable' | 'complete'): Promise<SunoClip[]> {
  const body = await client.call('audio-wait', { ids: [...ids], until });
  const list = Array.isArray(body.clips) ? body.clips : [body];
  return list.map(parseClip).filter((c): c is SunoClip => !!c && ids.includes(c.clipId));
}

/** The songwriter's credits and downloads left, or null where Suno does not say. */
export async function balance(client: SunoClient): Promise<{ credits: number | null; downloads: number | null }> {
  const body = await client.call('account-usage', {}, { timeoutMs: 20_000 });
  const a = body.suno_account as { credits_remaining?: unknown; download_credits_remaining?: unknown } | null | undefined;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  return { credits: num(a?.credits_remaining), downloads: num(a?.download_credits_remaining) };
}

export type DownloadAnswer = { kind: 'url'; url: string } | { kind: 'ask' } | { kind: 'wait' };

/** Asks Suno for the file. With `confirm` false it never spends a download: Suno answers 'ask' when it would. */
export async function askDownload(client: SunoClient, clipId: string, confirm: boolean): Promise<DownloadAnswer> {
  const body = await client.call('audio-download', { id: clipId, format: 'mp3', confirm });
  const url = text(body.url);
  if (url) {
    if (!isSunoFile(url)) throw new SunoError('failed', `The file is on a host that the app does not use: ${/^https?:\/\/([^/]+)/.exec(url)?.[1] ?? 'unknown'}`);
    return { kind: 'url', url };
  }
  if (body.status === 'requires_credit' || body.requires_credit === true) return { kind: 'ask' };
  if (body.status === 'processing') return { kind: 'wait' };
  throw new SunoError('failed', 'Suno gave no file');
}

/** Reads the file Suno gave. No sign-in is sent with it. */
export async function fetchFile(fetchImpl: (url: string) => Promise<Response>, url: string): Promise<{ bytes: Uint8Array; mime: string; ext: string }> {
  let bytes: Uint8Array;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) throw new SunoError('failed', `The file did not open (${res.status})`);
    bytes = new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    throw e instanceof SunoError ? e : new SunoError('offline');
  }
  const kind = sniffAudio(bytes);
  if (!kind || bytes.length < 1024) throw new SunoError('failed', 'The file is not audio');
  return { bytes, ...kind };
}

/** What the app says for each error. */
export function sunoMessage(e: unknown): string {
  const code = e instanceof SunoError ? e.code : 'failed';
  const detail = e instanceof SunoError && e.detail ? ` Suno says: ${e.detail}` : '';
  switch (code) {
    case 'signed_out':
      return 'Your Suno sign-in ended. Connect Suno again in Settings.';
    case 'offline':
      return 'The app could not reach Suno. Try again when you are online.';
    case 'no_credits':
      return 'Your Suno account does not have enough credits.';
    case 'not_on_plan':
      return `Your Suno plan does not include this.${detail}`;
    case 'rate_limited':
      return 'Suno has too many requests from your account. Wait a minute, then try again.';
    case 'not_found':
      return 'Suno cannot find this song. It may be deleted there.';
    case 'refused':
      return `Suno refused this request.${detail}`;
    default:
      return `Suno could not do this.${detail}`;
  }
}
