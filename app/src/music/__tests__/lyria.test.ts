import { describe, expect, it, vi } from 'vitest';
import { base64Bytes, createBase64Joiner, makeDemo, sniffAudio } from '../lyria';

const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
/** A fake MP3: an ID3 tag, then filler, cut into pieces. */
const mp3 = Array.from({ length: 4000 }, (_, i) => (i < 3 ? [0x49, 0x44, 0x33][i]! : i % 251));
const pieces = [mp3.slice(0, 1001), mp3.slice(1001, 2500), mp3.slice(2500)];
const sse = (events: unknown[]) => events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
const audioEvents = [
  ': OPENROUTER PROCESSING',
  ...pieces.map((p) => ({ choices: [{ delta: { audio: { data: b64(p) } } }] })),
  { choices: [{ delta: { content: '[Verse 1] la la' } }] },
  { choices: [{ finish_reason: 'stop', delta: {} }] },
  '[DONE]',
];

function streamOf(text: string, cut = 7): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream({
    pull(c) {
      if (at >= bytes.length) return c.close();
      c.enqueue(bytes.slice(at, at + cut));
      at += cut;
    },
  });
}

const okFetch = (body: string, asStream = true) =>
  vi.fn(async (_url: string, _init: { body: string }) =>
    asStream ? new Response(streamOf(body), { status: 200 }) : ({ ok: true, status: 200, body: null, text: async () => body } as unknown as Response),
  );

describe('makeDemo (#183)', () => {
  it('sends one request to OpenRouter with the audio modalities and stream on, and joins the audio pieces', async () => {
    const f = okFetch(sse(audioEvents));
    const r = await makeDemo({ key: 'sk-or-test-key-123456', model: 'google/lyria-3-pro-preview', prompt: 'Make a demo', fetchImpl: f as never });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]! as unknown as [string, { body: string; headers: Record<string, string> }];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(JSON.parse(init.body)).toEqual({ model: 'google/lyria-3-pro-preview', modalities: ['audio', 'text'], stream: true, messages: [{ role: 'user', content: 'Make a demo' }] });
    expect(init.headers.Authorization).toBe('Bearer sk-or-test-key-123456');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([...r.bytes]).toEqual(mp3);
    expect(r.mime).toBe('audio/mpeg');
    expect(r.text).toBe('[Verse 1] la la');
  });

  it('reads a reply that comes whole, with no stream', async () => {
    const r = await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(sse(audioEvents), false) as never });
    expect(r.ok && [...r.bytes]).toEqual(mp3);
  });

  it('maps HTTP errors and never retries', async () => {
    for (const [status, code] of [[401, 'bad_key'], [402, 'no_credits'], [429, 'rate_limited'], [503, 'overloaded']] as const) {
      const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'x' } }), { status }));
      expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: f as never })).toEqual({ ok: false, code });
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it('fails with no file when the stream has an error, no audio, or too little audio', async () => {
    const errored = sse([{ choices: [{ delta: { audio: { data: b64(mp3) } } }] }, { error: { code: 402, message: 'credits' } }]);
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(errored) as never })).toEqual({ ok: false, code: 'no_credits' });
    const stop = { choices: [{ finish_reason: 'stop', delta: {} }] };
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(sse([{ choices: [{ delta: { content: 'hi' } }] }, stop])) as never })).toEqual({ ok: false, code: 'no_audio' });
    const notAudio = sse([{ choices: [{ delta: { audio: { data: b64(Array.from({ length: 2000 }, () => 0x7b)) } } }] }, stop]);
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(notAudio) as never })).toEqual({ ok: false, code: 'no_audio' });
    const tiny = sse([{ choices: [{ delta: { audio: { data: b64([0x49, 0x44, 0x33, 1, 2]) } } }] }, stop]);
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(tiny) as never })).toEqual({ ok: false, code: 'no_audio' });
  });

  it('a stop before or during the request gives "cancelled"', async () => {
    const c = new AbortController();
    c.abort();
    const f = vi.fn(async (_u: string, init: { signal: AbortSignal }) => {
      if (init.signal.aborted) throw new Error('aborted');
      return new Response('');
    });
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: f as never, signal: c.signal })).toEqual({ ok: false, code: 'cancelled' });
  });

  it('a connection that breaks part way is "offline", and a slow one is "timeout"', async () => {
    const broken = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode(sse([{ choices: [{ delta: { audio: { data: b64(mp3) } } }] }])));
        c.error(new Error('reset'));
      },
    });
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: (async () => new Response(broken)) as never })).toEqual({ ok: false, code: 'offline' });
    const slow = (_u: string, init: { signal: AbortSignal }) => new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('abort'))));
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: slow as never, timeoutMs: 20 })).toEqual({ ok: false, code: 'timeout' });
  });
});

describe('a reply that is cut or split oddly (review of #183)', () => {
  it('a stream that ends with no finish reason and no [DONE] is not kept', async () => {
    const cut = sse(pieces.map((p) => ({ choices: [{ delta: { audio: { data: b64(p) } } }] })));
    expect(await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(cut) as never })).toEqual({ ok: false, code: 'offline' });
    const done = cut + 'data: [DONE]\n\n';
    expect((await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(done) as never })).ok).toBe(true);
  });

  it('joins base64 pieces cut inside a 4-character group', async () => {
    const all = b64(mp3);
    const cuts = [0, 1001, 1002, 2999, 3001, all.length];
    const events = cuts.slice(1).map((end, i) => ({ choices: [{ delta: { audio: { data: all.slice(cuts[i], end) } } }] }));
    const r = await makeDemo({ key: 'k', model: 'm', prompt: 'p', fetchImpl: okFetch(sse([...events, '[DONE]'])) as never });
    expect(r.ok && [...r.bytes]).toEqual(mp3);
    const j = createBase64Joiner();
    for (const piece of ['A', 'QI', 'D']) j.push(piece);
    expect([...j.end()]).toEqual([1, 2, 3]);
  });
});

describe('audio helpers', () => {
  it('decodes base64 and sniffs the file type', () => {
    expect([...base64Bytes(b64([1, 2, 3]))]).toEqual([1, 2, 3]);
    expect(sniffAudio(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toEqual({ mime: 'audio/wav', ext: 'wav' });
    expect(sniffAudio(new Uint8Array([0x49, 0x44, 0x33, 0]))).toEqual({ mime: 'audio/mpeg', ext: 'mp3' });
    expect(sniffAudio(new Uint8Array([0xff, 0xfb, 0, 0]))).toEqual({ mime: 'audio/mpeg', ext: 'mp3' });
    expect(sniffAudio(new TextEncoder().encode('{"error":1}'))).toBeNull();
  });
});
