import { describe, expect, it } from 'vitest';
import { createSseParser, readSse } from '../sse';

const collect = (chunks: string[]) => {
  const out: string[] = [];
  const p = createSseParser((d) => out.push(d));
  chunks.forEach((c) => p.push(c));
  p.end();
  return out;
};

describe('the SSE reader (spike #163)', () => {
  const STREAM = ': OPENROUTER PROCESSING\n\ndata: {"a":1}\n\ndata: {"b":2}\r\n\r\n: keep-alive\ndata: [DONE]\n\n';

  it('gives each event, skips comments and [DONE]', () => {
    expect(collect([STREAM])).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('gives the same events however the chunks are cut', () => {
    for (let size = 1; size < 12; size++) {
      const chunks: string[] = [];
      for (let i = 0; i < STREAM.length; i += size) chunks.push(STREAM.slice(i, i + size));
      expect(collect(chunks)).toEqual(['{"a":1}', '{"b":2}']);
    }
  });

  it('joins the data lines of one event, and keeps a last event with no blank line', () => {
    expect(collect(['data: one\ndata: two\n\ndata: last'])).toEqual(['one\ntwo', 'last']);
  });

  it('reads a byte stream, a letter split across chunks included', async () => {
    const bytes = new TextEncoder().encode('data: {"t":"é"}\n\n');
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, 13));
        c.enqueue(bytes.slice(13));
        c.close();
      },
    });
    const out: string[] = [];
    await readSse(body, (d) => out.push(d));
    expect(out).toEqual(['{"t":"é"}']);
  });
});
