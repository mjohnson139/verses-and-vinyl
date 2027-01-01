import { mapOpenRouterStatus, OPENROUTER_BASE_URL } from '../helper/openRouterProvider';
import type { ProviderErrorCode } from '../helper/chatProvider';
import { createSseParser } from '../helper/sse';
import { SUNO_MODEL } from '../helper/settings';
import { TEST_MODEL } from './testDemo';

/**
 * Song demos from Google Lyria through OpenRouter (#183, epic #168). OpenRouter serves Lyria on Chat Completions
 * with `modalities: ["audio", "text"]` and `stream: true`. The audio comes in pieces as base64 in
 * `choices[0].delta.audio.data` (MP3). The host and key are the helper's OpenRouter ones: no new host.
 */
export interface LyriaModel {
  id: string;
  name: string;
  /** Dollars for one demo, from OpenRouter's price list (2026-12-16). */
  price: number;
  /** What it costs, when it is not in dollars (Suno uses the songwriter's Suno credits). */
  cost?: string;
  note: string;
}

export const LYRIA_MODELS: readonly LyriaModel[] = [
  { id: 'google/lyria-3-pro-preview', name: 'Lyria 3 Pro', price: 0.08, note: 'A full song' },
  { id: 'google/lyria-4', name: 'Lyria 4', price: 0.1, note: 'The newest, a full song' },
  { id: 'google/lyria-3-clip-preview', name: 'Lyria 3 Clip', price: 0.04, note: 'A 30-second clip' },
  // #242: made on the songwriter's own Suno account. Suno's Create page says 10 credits for two songs (2026-12-25).
  { id: SUNO_MODEL, name: 'Suno', price: 0, cost: 'About 10 credits', note: 'Two full takes, on your Suno account' },
  // #229: made on the device from the chords. No request, no cost.
  { id: TEST_MODEL, name: 'Test sample', price: 0, note: 'A short tune from your chords, made on this device' },
];
export const DEFAULT_LYRIA = LYRIA_MODELS[0]!.id;

export const lyriaModel = (id: string): LyriaModel => LYRIA_MODELS.find((m) => m.id === id) ?? LYRIA_MODELS[0]!;
/** What a model costs, as the picker and the button say it. */
export const costText = (m: LyriaModel): string => m.cost ?? priceText(m.price);

/** The models the songwriter can use now: Lyria needs the OpenRouter key, Suno needs its sign-in. */
export const modelsFor = (has: { hasKey: boolean; suno: boolean }): LyriaModel[] =>
  LYRIA_MODELS.filter((m) => (m.id === SUNO_MODEL ? has.suno : m.id === TEST_MODEL ? true : has.hasKey));

/** The picked model, or the first one the songwriter can use. */
export const usableModel = (id: string, has: { hasKey: boolean; suno: boolean }): LyriaModel => {
  const list = modelsFor(has);
  return list.find((m) => m.id === id) ?? list[0]!;
};
export const priceText = (price: number) => (price === 0 ? 'Free' : `$${price.toFixed(2)}`);

/** A song can take minutes. Past this, the app stops waiting. */
const TIMEOUT_MS = 6 * 60_000;

export type DemoError = ProviderErrorCode | 'no_audio' | 'cancelled';
export type DemoResult = { ok: true; bytes: Uint8Array; mime: string; ext: string; text: string } | { ok: false; code: DemoError };

type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<Response>;

/** One base64 piece to bytes. Each piece is decoded alone, so padding inside the stream never breaks the file. */
export function base64Bytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function joinBytes(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The file type from the first bytes: WAV ("RIFF"), FLAC ("fLaC"), MP3 (an "ID3" tag or a frame sync), else null. */
export function sniffAudio(bytes: Uint8Array): { mime: string; ext: string } | null {
  const head = String.fromCharCode(...bytes.slice(0, 4));
  if (head === 'RIFF') return { mime: 'audio/wav', ext: 'wav' };
  if (head === 'fLaC') return { mime: 'audio/flac', ext: 'flac' };
  if (head.startsWith('ID3') || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3' };
  return null;
}

/**
 * Joins base64 pieces that may be cut anywhere, even inside a 4-character group: whole groups are decoded as they
 * come, and the rest waits for the next piece.
 */
export function createBase64Joiner() {
  const parts: Uint8Array[] = [];
  let rest = '';
  return {
    push(b64: string) {
      const s = rest + b64.replace(/\s+/g, '');
      const whole = s.length - (s.length % 4);
      rest = s.slice(whole);
      if (whole) parts.push(base64Bytes(s.slice(0, whole)));
    },
    /** The bytes; throws if a piece was left that is not base64. */
    end(): Uint8Array {
      if (rest) {
        parts.push(base64Bytes(rest.padEnd(rest.length + ((4 - (rest.length % 4)) % 4), '=')));
        rest = '';
      }
      return joinBytes(parts);
    },
  };
}

interface Chunk {
  error?: { code?: unknown; message?: string };
  choices?: { finish_reason?: string | null; delta?: { content?: unknown; audio?: { data?: unknown; transcript?: unknown } }; message?: { content?: unknown; audio?: { data?: unknown } } }[];
}

/**
 * Reads one streamed (or, if a fetch gives no stream, whole) reply. Pure apart from `fetchImpl`, so the tests feed
 * it any chunks. Sends exactly one request and never retries: each request costs the songwriter money.
 */
export async function makeDemo(opts: { key: string; model: string; prompt: string; fetchImpl: FetchFn; signal?: AbortSignal; timeoutMs?: number }): Promise<DemoResult> {
  const { key, model, prompt, fetchImpl, signal } = opts;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? TIMEOUT_MS);
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop);
  if (signal?.aborted) controller.abort();
  const lost = (): DemoResult => ({ ok: false, code: signal?.aborted ? 'cancelled' : timedOut ? 'timeout' : 'offline' });
  try {
    let res: Response;
    try {
      res = await fetchImpl(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        // No HTTP-Referer or X-Title: they would tell a third party which app sent the request.
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, modalities: ['audio', 'text'], stream: true, messages: [{ role: 'user', content: prompt }] }),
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
        // Not JSON: the status is enough.
      }
      return { ok: false, code: mapOpenRouterStatus(res.status, message) };
    }
    const audioIn = createBase64Joiner();
    let text = '';
    // A reply counts only when it ended properly: a finish reason or the [DONE] marker. A cut that looks like a clean
    // end must not be kept as a song.
    let finished = false;
    let tail = '';
    let error: Chunk['error'] | null = null;
    const take = (data: string) => {
      let chunk: Chunk;
      try {
        chunk = JSON.parse(data) as Chunk;
      } catch {
        return;
      }
      if (chunk.error) error = chunk.error;
      const choice = chunk.choices?.[0];
      if (!choice) return;
      if (choice.finish_reason === 'error') error ??= { message: 'finish_reason error' };
      else if (choice.finish_reason) finished = true;
      const audio = choice.delta?.audio?.data ?? choice.message?.audio?.data;
      if (typeof audio === 'string' && audio) {
        try {
          audioIn.push(audio);
        } catch {
          error ??= { message: 'bad audio piece' };
        }
      }
      const said = choice.delta?.content ?? choice.message?.content;
      if (typeof said === 'string') text += said;
    };
    try {
      if (res.body) {
        const parser = createSseParser(take);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const piece = decoder.decode(value, { stream: true });
          if ((tail + piece).includes('data: [DONE]')) finished = true;
          tail = piece.slice(-16);
          parser.push(piece);
        }
        parser.push(decoder.decode());
        parser.end();
      } else {
        const whole = await res.text();
        if (whole.includes('data: [DONE]')) finished = true;
        const parser = createSseParser(take);
        parser.push(whole);
        parser.end();
      }
    } catch {
      return lost();
    }
    if (error) {
      const e = error as { code?: unknown; message?: string };
      return { ok: false, code: typeof e.code === 'number' ? mapOpenRouterStatus(e.code, e.message ?? '') : 'failed' };
    }
    if (!finished) return { ok: false, code: 'offline' };
    let bytes: Uint8Array;
    try {
      bytes = audioIn.end();
    } catch {
      return { ok: false, code: 'failed' };
    }
    const kind = sniffAudio(bytes);
    // A few hundred bytes, or bytes that are not audio, is not a song: keep no file.
    if (bytes.length < 1024 || !kind) return { ok: false, code: 'no_audio' };
    return { ok: true, bytes, mime: kind.mime, ext: kind.ext, text: text.trim() };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** What the Sound tab says when a demo fails. */
export const DEMO_ERRORS: Record<DemoError, string> = {
  bad_key: 'OpenRouter did not accept your key. Check it in Settings.',
  no_credits: 'Your OpenRouter account has no credits left. Add credits on openrouter.ai, then try again.',
  refused: 'OpenRouter refused this request. Try a different sound or lyrics.',
  rate_limited: 'Too many requests. Wait a minute, then try again.',
  timeout: 'The demo took too long. Nothing was saved. OpenRouter may still charge for it. Try again later.',
  too_long: 'The song is too long for this model.',
  overloaded: 'The model is busy. Try again later.',
  offline: 'The connection broke before the demo was complete. Nothing was saved. Try again when you are online.',
  failed: 'The demo failed. Nothing was saved.',
  no_audio: 'The model sent no audio. Nothing was saved.',
  cancelled: 'Stopped. Nothing was saved. OpenRouter may still charge for it.',
};
