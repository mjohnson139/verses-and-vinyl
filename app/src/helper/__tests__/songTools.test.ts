import { createSong, type Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { fakeProvider } from '../chatProvider';
import { ERROR_COPY } from '../songChat';
import { buildToolRequest, chordIdeaSymbols, cleanToolResult, createRhymeCache, PRE, runTool, toolBlocker, TOOL_TIER } from '../songTools';

let n = 0;
const empty: Song = { ...createSong(1, () => `id${n++}`), id: 's1' };
const sec = empty.sections[empty.arrangement[0]!.sectionId]!;
const song: Song = {
  ...empty,
  title: 'Home',
  sections: { ...empty.sections, [sec.id]: { ...sec, lines: [{ id: 'a', text: 'Streetlights hum', chords: [{ id: 'c', offset: 0, symbol: 'G' }] }, { id: 'b', text: 'Take me home', chords: [] }] } },
};
const ctxLines = { sections: [{ name: sec.name, lines: ['Streetlights hum', 'Take me home'] }] };

describe('buildToolRequest', () => {
  it('feedback: PRE as system, the ChordPro song and the JSON shape in the user message, default tier', () => {
    const r = buildToolRequest('feedback', song, {});
    expect(r.system).toBe(PRE);
    expect(r.messages[0]!.content).toContain('[G]Streetlights hum');
    expect(r.messages[0]!.content).toContain('"strengths"');
    expect(r.tier).toBe('default');
  });
  it('rhymes: the lower-cased word, cut to 40 characters, fast tier', () => {
    const r = buildToolRequest('rhymes', song, { word: '  HOME ' });
    expect(r.messages[0]!.content).toContain('for the word "home"');
    expect(r.tier).toBe('fast');
    expect(buildToolRequest('rhymes', song, { word: 'x'.repeat(60) }).messages[0]!.content).toContain(`"${'x'.repeat(40)}"`);
  });
  it('line check: numbered lines per section', () => {
    const c = buildToolRequest('lines', song, {}).messages[0]!.content;
    expect(c).toContain(`Section 1: ${sec.name}\n1. Streetlights hum\n2. Take me home`);
  });
  it('chord ideas: the chosen line and its section', () => {
    const r = buildToolRequest('chords', song, { lineId: 'b' });
    expect(r.messages[0]!.content).toContain(`from the "${sec.name}" section: "Take me home"`);
    expect(r.context).toEqual({ lineId: 'b' });
  });
  it('uses the fast model for rhymes only', () => {
    expect(TOOL_TIER).toEqual({ feedback: 'default', rhymes: 'fast', lines: 'default', chords: 'default' });
  });
});

describe('toolBlocker', () => {
  it('asks for a word, lines, or a line first', () => {
    expect(toolBlocker('rhymes', song, { word: ' ' })).toBe('Type a word first');
    expect(toolBlocker('feedback', empty, {})).toBe('Write a few lines first');
    expect(toolBlocker('chords', song, {})).toBe('Tap a line first');
    expect(toolBlocker('chords', song, { lineId: 'a' })).toBeNull();
  });
});

describe('cleanToolResult', () => {
  const good = (tool: Parameters<typeof cleanToolResult>[0], v: unknown, ctx = {}) => cleanToolResult(tool, `Sure! ${JSON.stringify(v)} done`, ctx);
  it('feedback: caps counts and lengths, drops blanks', () => {
    const out = good('feedback', { strengths: ['a', ' ', 'b', 'c', 'd'], questions: ['q1', 'q2', 'q3'], tip: 't'.repeat(400) });
    expect(out).toEqual({ ok: true, result: { strengths: ['a', 'b', 'c'], questions: ['q1', 'q2'], tip: 't'.repeat(260) } });
  });
  it('feedback: wrong types give empty fields, not errors', () => {
    expect(good('feedback', { strengths: 'nope', questions: 4, tip: null })).toEqual({ ok: true, result: { strengths: [], questions: [], tip: '' } });
  });
  it('rhymes: caps 12, 10 and 8 words of 30 characters', () => {
    const many = Array.from({ length: 20 }, (_, i) => 'w' + i);
    const out = good('rhymes', { perfect: many, near: many, related: [...many, 'z'.repeat(50)] }, { word: 'home' });
    if (!out.ok) throw new Error('bad');
    const r = out.result as { word: string; perfect: string[]; near: string[]; related: string[] };
    expect([r.word, r.perfect.length, r.near.length, r.related.length]).toEqual(['home', 12, 10, 8]);
  });
  it('line check: one item per line, syllables checked, bad counts show ?', () => {
    const out = good('lines', { sections: [{ lines: [{ syllables: 4.4, note: 'n'.repeat(200) }, { syllables: 99 }] }] }, ctxLines);
    expect(out).toEqual({ ok: true, result: { rows: [{ name: sec.name, items: [{ text: 'Streetlights hum', syl: 4, note: 'n'.repeat(140) }, { text: 'Take me home', syl: '?', note: '' }] }] } });
    expect(good('lines', { sections: 'x' }, ctxLines)).toMatchObject({ ok: true, result: { rows: [{ items: [{ syl: '?' }, { syl: '?' }] }] } });
  });
  it('chord ideas: keeps 3 ideas, first 4 chords checked (as the prototype), drops bad chords and empty ideas', () => {
    const out = good('chords', { key: 'G major', ideas: [{ chords: ['G', 'nope', 'D/F#', 'Cadd9', 'Em', 'Am'], feel: 'warm' }, { chords: ['xx'], feel: 'drop me' }, { chords: ['C'] }, { chords: ['D'] }, { chords: ['E'] }] }, { lineId: 'b' });
    expect(out).toEqual({ ok: true, result: { lineId: 'b', key: 'G major', ideas: [{ chords: ['G', 'D/F#', 'Cadd9'], feel: 'warm' }, { chords: ['C'], feel: '' }] } });
  });
  it('fails with bad_output on non-JSON and never throws', () => {
    for (const t of ['no json here', '{broken', '', '{"a":1']) expect(cleanToolResult('feedback', t, {})).toEqual({ ok: false, code: 'bad_output' });
    expect(cleanToolResult('feedback', undefined as unknown as string, {})).toEqual({ ok: false, code: 'bad_output' });
  });
  it('lists each idea chord once, in order', () => {
    expect(chordIdeaSymbols({ lineId: 'a', key: '', ideas: [{ chords: ['C', 'G'], feel: '' }, { chords: ['G', 'D'], feel: '' }] })).toEqual(['C', 'G', 'D']);
  });
});

describe('rhyme cache', () => {
  it('is per word and ignores case and spaces', () => {
    const c = createRhymeCache();
    const r = { word: 'home', perfect: ['dome'], near: [], related: [] };
    c.set('Home', r);
    expect(c.get(' home ')).toBe(r);
    expect(c.get('road')).toBeUndefined();
  });
});

describe('runTool', () => {
  it('asks once for a word and answers the second time from the cache', async () => {
    const provider = fakeProvider([JSON.stringify({ perfect: ['dome'] })]);
    const cache = createRhymeCache();
    const a = await runTool('rhymes', song, { word: 'Home' }, { provider, cache });
    const b = await runTool('rhymes', song, { word: 'home' }, { provider, cache });
    expect(a).toEqual(b);
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]).toMatchObject({ tier: 'fast', maxTokens: 8000 });
  });
  it('asks Sonnet tools for 16000 tokens and cuts long text without splitting an emoji', async () => {
    const provider = fakeProvider([JSON.stringify({ strengths: ['😀'.repeat(300)], questions: [], tip: '' })]);
    const out = await runTool('feedback', song, {}, { provider });
    expect(provider.requests[0]).toMatchObject({ tier: 'default', maxTokens: 16000 });
    expect(out.ok && out.result.strengths[0]).toBe('😀'.repeat(240));
  });
  it('turns provider errors and bad output into the helper copy, and does not cache them', async () => {
    const cache = createRhymeCache();
    expect(await runTool('feedback', song, {}, { provider: fakeProvider([{ ok: false, code: 'rate_limited' }]) })).toEqual({ ok: false, message: ERROR_COPY.rate_limited });
    expect(await runTool('rhymes', song, { word: 'x' }, { provider: fakeProvider(['sorry, no']), cache })).toEqual({ ok: false, message: ERROR_COPY.failed });
    expect(cache.get('x')).toBeUndefined();
  });
  it('does not call the model when it cannot start', async () => {
    const provider = fakeProvider(['{}']);
    expect(await runTool('feedback', empty, {}, { provider })).toEqual({ ok: false, message: 'Write a few lines first' });
    expect(provider.requests).toHaveLength(0);
  });
});
