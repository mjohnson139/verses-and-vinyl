import { createSong, type Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { fakeProvider, type ProviderErrorCode } from '../chatProvider';
import { CHANGED_MESSAGE, EMPTY_ASK_MESSAGE, ERROR_COPY, initialChat, partialSummary, sendChat } from '../songChat';

let n = 0;
const song: Song = { ...createSong(1, () => `id${n++}`), id: 's1' };

const draft = JSON.stringify({
  summary: 'Wrote a first verse and chorus.',
  song: {
    title: 'Home',
    key: 'G major',
    bpm: 90,
    sections: [
      { ref: 'n1', kind: 'verse', name: 'Verse 1', lines: [{ text: '[G]Driving home on a [C]rainy night' }, { text: 'Lights are [D]low' }] },
      { ref: 'n2', kind: 'chorus', name: 'Chorus', lines: [{ text: '[Em]Take me home' }] },
    ],
    arrangement: ['n1', 'n2', 'n1'],
  },
});

const run = (provider: ReturnType<typeof fakeProvider>, ask = 'a song about the drive home', state = initialChat(), getSong = () => song) =>
  sendChat(state, ask, { provider, getSong });

describe('sendChat', () => {
  it('turns one request on an empty song into a review with sections, lines and chords', async () => {
    const out = await run(fakeProvider([draft]));
    if (out.status.kind !== 'review' || !out.status.review) throw new Error('expected a review');
    expect(out.status.summary).toBe('Wrote a first verse and chorus.');
    // New sections arrive as one "structure" change; their lines are in the proposal (as in the prototype).
    expect(out.status.review.changes.map((c) => c.type)).toContain('structure');
    const { sections } = out.status.review.proposal;
    expect(sections.map((s) => s.name)).toEqual(['Verse 1', 'Chorus']);
    expect(sections[0]!.lines.map((l) => l.text)).toEqual(['Driving home on a rainy night', 'Lights are low']);
    expect(sections[0]!.lines[0]!.chords.length).toBe(2);
    expect(out.turns.map((t) => t.role)).toEqual(['user', 'assistant']);
    expect(out.turns[1]!.text).toBe('Wrote a first verse and chorus.');
  });

  it('sends earlier turns with a follow-up', async () => {
    const provider = fakeProvider([draft, draft]);
    const first = await run(provider);
    await run(provider, 'make it sadder', first);
    const msgs = provider.requests[1]!.messages;
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(msgs[0]!.content).toBe('a song about the drive home');
    expect(msgs[1]!.content).toBe('Wrote a first verse and chorus.');
    expect(msgs[2]!.content).toContain('make it sadder');
  });

  it('refuses an empty ask without calling the provider', async () => {
    const provider = fakeProvider([draft]);
    const out = await run(provider, '   ');
    expect(out.status).toEqual({ kind: 'error', message: EMPTY_ASK_MESSAGE });
    expect(provider.requests).toHaveLength(0);
  });

  it.each(Object.keys(ERROR_COPY) as ProviderErrorCode[])('maps %s to its copy', async (code) => {
    const out = await run(fakeProvider([{ ok: false, code }]));
    expect(out.status).toEqual({ kind: 'error', message: ERROR_COPY[code] });
    expect(out.turns).toEqual([]);
  });

  it('has the prototype copy', () => {
    expect(ERROR_COPY.rate_limited).toBe('Claude needs a short break. Try again in a minute.');
    expect(ERROR_COPY.offline).toBe('No connection. Try again when you are online.');
    expect(ERROR_COPY.bad_key).toBe('Anthropic did not accept your key. Check it in Settings.');
  });

  it('errors when the song changed while sending', async () => {
    let current = song;
    const provider = fakeProvider([
      () => {
        current = { ...song, title: 'Edited meanwhile' };
        return draft;
      },
    ]);
    const out = await run(provider, 'x', initialChat(), () => current);
    expect(out.status).toEqual({ kind: 'error', message: CHANGED_MESSAGE });
  });

  it('errors on output that is not JSON or not a song', async () => {
    for (const text of ['sorry, no', '{ not json }', '[1,2]']) {
      const out = await run(fakeProvider([text]));
      expect(out.status.kind).toBe('error');
    }
  });

  it('shows the summary and no review when nothing changes', async () => {
    const same = JSON.stringify({ summary: 'It already works.', song: { title: song.title, sections: [], arrangement: [] } });
    const out = await run(fakeProvider([same]));
    expect(out.status).toEqual({ kind: 'review', summary: 'It already works.', review: null });
  });
});

describe('streaming the summary', () => {
  it('shows only the summary words as they arrive, then ends with the same review', async () => {
    const cut = [draft.slice(0, 5), draft.slice(5, 22), draft.slice(22, 40), draft.slice(40)];
    const seen: string[] = [];
    const streamed = await sendChat(initialChat(), 'a song about the drive home', { provider: fakeProvider([{ deltas: cut }]), getSong: () => song, onSummary: (s) => seen.push(s) });
    expect(seen.length).toBe(4);
    expect(seen[0]).toBe('');
    expect(seen.at(-1)).toBe('Wrote a first verse and chorus.');
    for (let i = 1; i < seen.length; i++) expect(seen[i]!.startsWith(seen[i - 1]!)).toBe(true);
    expect(streamed.status).toMatchObject({ kind: 'review', summary: 'Wrote a first verse and chorus.' });
    expect(streamed.turns).toEqual((await run(fakeProvider([draft]), 'a song about the drive home')).turns);
  });

  it('reads escapes and waits for half an escape', () => {
    expect(partialSummary('{"summary":"Say \\"hi\\" now\\nok')).toBe('Say "hi" now\nok');
    expect(partialSummary('{"summary":"a\\')).toBe('a');
    expect(partialSummary('{"summary":"caf\\u00e')).toBe('caf');
    expect(partialSummary('{"summary":"caf\\u00e9"')).toBe('café');
    expect(partialSummary('{"sum')).toBe('');
  });
});
