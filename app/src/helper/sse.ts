/**
 * A small server-sent events reader for OpenRouter's streamed replies (spike #163). It hands each event's `data`
 * to `onData`, skips comment lines (": OPENROUTER PROCESSING" keep-alives) and the `[DONE]` marker, and joins the
 * `data:` lines of one event. Pure: no network, so the tests feed it chunks cut at any place.
 */
export function createSseParser(onData: (data: string) => void) {
  let buffer = '';
  let lines: string[] = [];
  const dispatch = () => {
    if (!lines.length) return;
    const data = lines.join('\n');
    lines = [];
    if (data !== '[DONE]') onData(data);
  };
  const line = (raw: string) => {
    const l = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (l === '') return dispatch();
    if (l.startsWith(':')) return;
    if (l.startsWith('data:')) lines.push(l.slice(5).replace(/^ /, ''));
    // `event:`, `id:` and `retry:` lines carry nothing this app uses.
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      let at = buffer.indexOf('\n');
      while (at >= 0) {
        line(buffer.slice(0, at));
        buffer = buffer.slice(at + 1);
        at = buffer.indexOf('\n');
      }
    },
    /** The stream ended: a last event with no blank line after it still counts. */
    end() {
      if (buffer) line(buffer);
      buffer = '';
      dispatch();
    },
  };
}

/** Reads a fetch body to the end through the parser. Throws if the connection breaks part way. */
export async function readSse(body: ReadableStream<Uint8Array>, onData: (data: string) => void): Promise<void> {
  const parser = createSseParser(onData);
  const reader = body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parser.push(decoder.decode(value, { stream: true }));
  }
  parser.push(decoder.decode());
  parser.end();
}
