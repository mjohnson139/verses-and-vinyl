import { actionByName, applyProposal, CATALOG, catalogTools, type AppState } from '@verses-and-vinyl/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askHelper, buildAskMessage, MAX_ROWS, MAX_TURNS, OUT_OF_TURNS_NOTE, SUMMARY_SONGS_MAX } from '../appHelper';
import { APP_HELPER_SYSTEM } from '../appHelperPrompt';
import { READ_TOOLS, runReadTool } from '../appHelperRead';
import { fakeToolProvider, toolEnd, toolUse } from '../chatProvider';
import { ASKS, BLUE, fixtureLibrary, NOW, OLD, ROAD, scriptFor } from './fixtures/appHelperAsks';

const BAND_ACTIONS = ['createBand', 'renameBand', 'setBandPlayers', 'deleteBand'];
const PORCH = { id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo', qualities: 'bright', name: 'Sam' }], createdAt: NOW, updatedAt: NOW, schemaVersion: 1 };
let n = 0;
const makeId = () => `new${++n}`;
const base = (provider: ReturnType<typeof fakeToolProvider>, ask = 'do it', state: AppState = fixtureLibrary()) => ({ ask, state, provider, now: NOW, makeId });

afterEach(() => vi.restoreAllMocks());

describe('the 12 asks (R6, scripted)', () => {
  it.each(ASKS.map((a) => [a.n, a] as const))('ask %i turns the scripted calls into the expected rows', async (_n, ask) => {
    n = 0;
    const state = fixtureLibrary();
    const before = JSON.stringify(state);
    const provider = fakeToolProvider(scriptFor(ask));
    const out = await askHelper({ ...base(provider, ask.ask, state) });
    if (!out.ok) throw new Error(out.code);
    expect(out.dropped).toEqual([]);
    expect(out.text).toBe(ask.reply);
    expect(out.rows.map((r) => r.name)).toEqual(ask.expected.map((e) => e.name));
    ask.expected.forEach((e, i) => {
      expect(out.rows[i]!.input).toMatchObject(e.input);
      if (e.check) expect(e.check(out.rows[i]!.input as Record<string, unknown>)).toBe(true);
      expect(out.rows[i]!.keep).toBe(e.keep ?? true);
      expect(out.rows[i]!.summary.length).toBeGreaterThan(0);
    });
    expect(JSON.stringify(state)).toBe(before);
    // The kept rows apply on the real state, as one result.
    const applied = applyProposal(state, out.rows, { now: NOW, makeId });
    expect(applied.failed).toEqual([]);
    expect(applied.applied).toEqual(out.rows.filter((r) => r.keep).map((r) => r.id));
  });
});

describe('askHelper', () => {
  it('passes the text of each turn as it arrives, starting again on a new turn', async () => {
    const provider = fakeToolProvider([{ deltas: ['Look', 'ing.'], result: toolUse([{ name: 'listAlbums', input: {} }], 'Looking.') }, { deltas: ['All ', 'done.'], result: toolEnd('All done.') }]);
    const seen: string[] = [];
    const out = await askHelper({ ask: 'x', state: { songs: [], albums: [] }, provider, now: 1, makeId: () => 'id', onText: (t) => seen.push(t) });
    expect(seen).toEqual(['', 'Look', 'Looking.', '', 'All ', 'All done.']);
    expect(out).toMatchObject({ ok: true, text: 'All done.' });
  });

  it('sends the system prompt, read tools, the catalog tools and a library summary without whole songs', async () => {
    const provider = fakeToolProvider([toolEnd('Nothing to do.')]);
    await askHelper(base(provider, 'hello'));
    const req = provider.requests[0]!;
    expect(req.system).toBe(APP_HELPER_SYSTEM);
    const offered = catalogTools().map((t) => t.name);
    expect(req.tools.map((t) => t.name)).toEqual(['listSongs', 'listAlbums', 'readSong', 'searchSongs', 'listBands', ...offered]);
    const first = req.turns[0]!;
    if (first.role !== 'user') throw new Error('first turn');
    expect(first.text).toContain('hello');
    expect(first.text).toContain(`${BLUE} | Blue hours`);
    expect(first.text).toContain(`${ROAD} | Road songs | 2 songs`);
    expect(first.text).not.toContain('start_of_verse');
  });

  it('offers the band actions, which become rows with the players listed (#217)', async () => {
    n = 0;
    const provider = fakeToolProvider([
      toolUse([{ name: 'createBand', input: { name: 'Night Bus', songId: BLUE, players: [{ instrument: 'banjo', qualities: 'bright' }, { instrument: 'upright bass' }] } }]),
      toolEnd('ok'),
    ]);
    const out = await askHelper(base(provider, 'make a band'));
    for (const name of BAND_ACTIONS) expect(provider.requests[0]!.tools.map((t) => t.name)).toContain(name);
    if (!out.ok) throw new Error(out.code);
    expect(out.rows[0]!.summary).toBe('Make the band "Night Bus" and use it for "Blue hours":\n• banjo (bright)\n• upright bass');
    const answers = provider.requests[1]!.turns.at(-1);
    expect(answers?.role === 'tool' && answers.results[0]!.content).toContain('New band id: new');
  });

  it('lets the model see bands: in the summary, in listBands and in readSong (#217)', async () => {
    const lib = fixtureLibrary();
    const state: AppState = { ...lib, bands: [PORCH], songs: lib.songs.map((s) => (s.id === BLUE ? { ...s, bandId: 'b1', sound: 'slow folk' } : s)) };
    const provider = fakeToolProvider([toolUse([{ name: 'listBands', input: {} }, { name: 'readSong', input: { songId: BLUE } }]), toolEnd('ok')]);
    await askHelper(base(provider, 'x', state));
    const first = provider.requests[0]!.turns[0]!;
    expect(first.role === 'user' && first.text).toContain('- b1 | The Porch | banjo (bright)');
    const answers = provider.requests[1]!.turns.at(-1);
    if (answers?.role !== 'tool') throw new Error('expected tool turn');
    expect(JSON.parse(answers.results[0]!.content)).toEqual([{ id: 'b1', name: 'The Porch', players: PORCH.players, songs: [{ id: BLUE, title: 'Blue hours' }] }]);
    expect(answers.results[1]!.content).toContain('"bandId":"b1"');
  });

  it('names the song or band the ask came from, with its sound, key and tempo (#217)', () => {
    const lib = fixtureLibrary();
    const state: AppState = { ...lib, bands: [PORCH], songs: lib.songs.map((s) => (s.id === BLUE ? { ...s, sound: 'slow folk' } : s)) };
    expect(buildAskMessage('x', state, 0, { songId: BLUE })).toContain(`The open song: ${BLUE} | Blue hours | key: G major | tempo: 80 bpm | sound: "slow folk" | band: none | players: none`);
    expect(buildAskMessage('x', state, 0, { bandId: 'b1' })).toContain('The open band: b1 | The Porch | players: [{"instrument":"banjo","qualities":"bright","name":"Sam"}]');
    expect(buildAskMessage('x', state)).not.toContain('The open');
  });

  it('shows in the review row which players a new list removes (#217)', async () => {
    const state: AppState = { ...fixtureLibrary(), bands: [{ ...PORCH, players: [...PORCH.players, { instrument: 'cello' }] }] };
    const provider = fakeToolProvider([toolUse([{ name: 'setBandPlayers', input: { bandId: 'b1', players: [{ instrument: 'cello', qualities: 'low' }] } }]), toolEnd('ok')]);
    const out = await askHelper(base(provider, 'x', state));
    expect(out.ok && out.rows[0]!.summary).toBe('Set the players of the band "The Porch" to:\n• cello (low)\nRemove: Sam: banjo');
  });

  it('never says "instruments" in the system text or the tool text (R7)', () => {
    expect(JSON.stringify([APP_HELPER_SYSTEM, ...READ_TOOLS, ...catalogTools()])).not.toMatch(/instruments/i);
  });

  it('caps the library summary', () => {
    const lib = fixtureLibrary();
    const songs = Array.from({ length: SUMMARY_SONGS_MAX + 25 }, (_, i) => ({ ...lib.songs[0]!, id: `s${i}` }));
    const text = buildAskMessage('x', { songs, albums: [] });
    expect(text.split('\n').filter((l) => l.startsWith('- s')).length).toBe(SUMMARY_SONGS_MAX);
    expect(text).toContain('...and 25 more songs. Use listSongs');
  });

  it('answers a read tool at once, on the draft', async () => {
    const provider = fakeToolProvider([
      toolUse([{ name: 'renameSong', input: { songId: OLD, title: 'Fresh' } }]),
      toolUse([{ name: 'readSong', input: { songId: OLD } }, { name: 'listAlbums', input: {} }, { name: 'searchSongs', input: { text: 'fresh' } }]),
      toolEnd('done'),
    ]);
    const out = await askHelper(base(provider));
    const answers = provider.requests[2]!.turns.at(-1);
    if (answers?.role !== 'tool') throw new Error('expected tool turn');
    expect(answers.results).toHaveLength(3);
    expect(answers.results[0]!.content).toContain('{title: Fresh}');
    expect(answers.results[2]!.content).toContain(OLD);
    expect(out.ok && out.rows).toHaveLength(1);
  });

  it('tells the model the new ids, and an invalid call is an error that is dropped', async () => {
    const provider = fakeToolProvider([
      toolUse([{ name: 'createAlbum', input: { name: 'Mix' } }, { name: 'setKey', input: { songId: 'nope', key: 'D major' } }, { name: 'whatever', input: {} }]),
      toolEnd('ok'),
    ]);
    const out = await askHelper(base(provider));
    const answers = provider.requests[1]!.turns.at(-1);
    if (answers?.role !== 'tool') throw new Error('expected tool turn');
    expect(answers.results[0]!.isError).toBeUndefined();
    expect(answers.results[0]!.content).toMatch(/^Proposed: Make the album "Mix"\nNew album id: new\d+$/);
    expect(answers.results[1]).toMatchObject({ isError: true, content: expect.stringContaining('No song with id "nope"') });
    expect(answers.results[2]!.isError).toBe(true);
    if (!out.ok) throw new Error(out.code);
    expect(out.rows.map((r) => r.name)).toEqual(['createAlbum']);
    expect(out.dropped.map((d) => d.name)).toEqual(['setKey', 'whatever']);
  });

  it('never applies a call that fails validate (poisoned apply)', async () => {
    const action = actionByName('renameSong')!;
    const apply = vi.spyOn(action, 'apply').mockImplementation(() => {
      throw new Error('apply must not run');
    });
    const provider = fakeToolProvider([toolUse([{ name: 'renameSong', input: { songId: 'nope', title: 'x' } }, { name: 'renameSong', input: { songId: OLD } }, { name: 'renameSong', input: 'text' }]), toolEnd('ok')]);
    const out = await askHelper(base(provider));
    expect(apply).not.toHaveBeenCalled();
    if (!out.ok) throw new Error(out.code);
    expect(out.rows).toEqual([]);
    expect(out.dropped).toHaveLength(3);
  });

  it('survives an apply that throws', async () => {
    vi.spyOn(actionByName('renameSong')!, 'apply').mockImplementation(() => {
      throw new Error('boom');
    });
    const provider = fakeToolProvider([toolUse([{ name: 'renameSong', input: { songId: OLD, title: 'x' } }]), toolEnd('ok')]);
    const out = await askHelper(base(provider));
    expect(out.ok && out.rows).toEqual([]);
    const answers = provider.requests[1]!.turns.at(-1);
    expect(answers?.role === 'tool' && answers.results[0]!.isError).toBe(true);
  });

  it('keeps a later call working on an id from an earlier one, and replays the ids on apply', async () => {
    n = 0;
    const provider = fakeToolProvider([
      toolUse([{ name: 'createAlbum', input: { name: 'Mix' } }]),
      (req) => {
        const last = req.turns.at(-1);
        const id = last?.role === 'tool' ? /New album id: (\S+)/.exec(last.results[0]!.content)![1]! : '';
        return toolUse([{ name: 'addToAlbum', input: { albumId: id, songIds: [BLUE] } }]);
      },
      toolEnd('ok'),
    ]);
    const state = fixtureLibrary();
    const out = await askHelper(base(provider, 'x', state));
    if (!out.ok) throw new Error(out.code);
    expect(out.rows).toHaveLength(2);
    expect(out.rows[0]!.madeIds).toHaveLength(1);
    const applied = applyProposal(state, out.rows, { now: NOW, makeId: () => 'other' });
    expect(applied.failed).toEqual([]);
    expect(applied.state.albums.find((a) => a.name === 'Mix')!.trackIds).toEqual([BLUE]);
  });

  it('a no-op call is not a row', async () => {
    const provider = fakeToolProvider([toolUse([{ name: 'setKey', input: { songId: BLUE, key: 'G major' } }]), toolEnd('ok')]);
    const out = await askHelper(base(provider));
    expect(out.ok && out.rows).toEqual([]);
    expect(out.ok && out.dropped).toEqual([]);
  });

  it('starts a destructive row as skip', async () => {
    const provider = fakeToolProvider([toolUse([{ name: 'deleteSong', input: { songId: OLD } }]), toolEnd('ok')]);
    const out = await askHelper(base(provider));
    expect(out.ok && out.rows[0]).toMatchObject({ destructive: true, keep: false });
  });

  it('stops at maxTurns with a note and what it has', async () => {
    const provider = fakeToolProvider([toolUse([{ name: 'listAlbums', input: {} }], 'still working')]);
    const out = await askHelper({ ...base(provider), maxTurns: 3 });
    expect(provider.requests).toHaveLength(3);
    expect(out.ok && out.text).toBe(`still working ${OUT_OF_TURNS_NOTE}`);
    expect(MAX_TURNS).toBe(8);
  });

  it('caps the rows', async () => {
    const calls = Array.from({ length: MAX_ROWS + 5 }, (_, i) => ({ name: 'newSong', input: { title: `t${i}` } }));
    const out = await askHelper(base(fakeToolProvider([toolUse(calls), toolEnd('ok')])));
    if (!out.ok) throw new Error(out.code);
    expect(out.rows).toHaveLength(MAX_ROWS);
    expect(out.dropped).toHaveLength(5);
  });

  it.each(['rate_limited', 'bad_key', 'offline', 'timeout'] as const)('returns the code %s', async (code) => {
    expect(await askHelper(base(fakeToolProvider([{ ok: false, code }])))).toEqual({ ok: false, code });
  });

  it('maps a refusal and a cut-off reply to codes, and runs no call from them', async () => {
    const calls = [{ id: 'c', name: 'renameSong', input: { songId: OLD, title: 'x' } }];
    expect(await askHelper(base(fakeToolProvider([{ ok: true, text: '', toolCalls: calls, stop: 'refused' }])))).toEqual({ ok: false, code: 'refused' });
    expect(await askHelper(base(fakeToolProvider([{ ok: true, text: '', toolCalls: calls, stop: 'too_long' }])))).toEqual({ ok: false, code: 'too_long' });
  });

  it('stops on abort', async () => {
    const ctl = new AbortController();
    const provider = fakeToolProvider([() => {
      ctl.abort();
      return toolUse([{ name: 'listAlbums', input: {} }]);
    }]);
    expect(await askHelper({ ...base(provider), signal: ctl.signal })).toEqual({ ok: false, code: 'aborted' });
    expect(provider.requests).toHaveLength(1);
  });

  it('passes the raw reply back unchanged', async () => {
    const raw = [{ type: 'thinking', thinking: 'hm', signature: 'sig' }, { type: 'tool_use', id: 'call_1', name: 'listAlbums', input: {} }];
    const provider = fakeToolProvider([{ ok: true, text: '', stop: 'tool_use', toolCalls: [{ id: 'call_1', name: 'listAlbums', input: {} }], raw }, toolEnd('ok')]);
    await askHelper(base(provider));
    const turn = provider.requests[1]!.turns[1]!;
    expect(turn.role === 'assistant' && turn.raw).toEqual(raw);
  });
});

describe('R3 fuzz: 200 random and malformed calls', () => {
  it('never crashes and never touches the real state', async () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const names = [...CATALOG.map((a) => a.name), 'listSongs', 'listAlbums', 'readSong', 'searchSongs', 'nope', '__proto__', 'constructor', ''];
    const ids = [BLUE, OLD, ROAD, 'x', '', '__proto__'];
    const junk = (depth = 0): unknown => {
      const k = Math.floor(rnd() * 9);
      if (k === 0) return null;
      if (k === 1) return pick(ids);
      if (k === 2) return Math.floor(rnd() * 400) - 50;
      if (k === 3) return rnd() < 0.5;
      if (k === 4) return 'x'.repeat(Math.floor(rnd() * 400));
      if (k === 5 && depth < 3) return Array.from({ length: Math.floor(rnd() * 4) }, () => junk(depth + 1));
      if (depth < 3) return Object.fromEntries(['songId', 'albumId', 'sectionId', 'lineId', 'chordId', 'occurrenceId', 'name', 'title', 'key', 'bpm', 'text', 'view', 'songIds', 'at', 'to', 'symbol', 'offset', 'delta', 'dir'].filter(() => rnd() < 0.3).map((f) => [f, junk(depth + 1)]));
      return undefined;
    };
    const calls = Array.from({ length: 200 }, (_, i) => ({ id: `c${i}`, name: pick(names), input: junk() }));
    const state = fixtureLibrary();
    const before = JSON.stringify(state);
    const provider = fakeToolProvider([{ ok: true, text: '', stop: 'tool_use', toolCalls: calls }, toolEnd('ok')]);
    const out = await askHelper(base(provider, 'x', state));
    expect(out.ok).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
    if (out.ok) {
      expect(out.rows.length + out.dropped.length).toBeLessThanOrEqual(200);
      // Every row the loop kept applies cleanly on the real state.
      expect(applyProposal(state, out.rows, { now: NOW, makeId }).failed).toEqual([]);
    }
    const answers = provider.requests[1]!.turns.at(-1);
    expect(answers?.role === 'tool' && answers.results).toHaveLength(200);
  });
});

describe('review fixes', () => {
  it('returns the base state it started from', async () => {
    const state = fixtureLibrary();
    const out = await askHelper(base(fakeToolProvider([toolEnd('ok')]), 'x', state));
    expect(out.ok && out.base).toBe(state);
  });

  it('never throws when the provider throws', async () => {
    const provider = { sendTools: async () => { throw new Error('boom'); } } as unknown as ReturnType<typeof fakeToolProvider>;
    expect(await askHelper(base(provider))).toEqual({ ok: false, code: 'failed' });
  });

  it('cuts long titles to 80 code points and the ask to 2000', () => {
    const state = fixtureLibrary();
    const long = '🎵'.repeat(200);
    const text = buildAskMessage('a'.repeat(5000), { ...state, songs: [{ ...state.songs[0]!, title: long }] });
    expect(text.split('\n')[0]!.length).toBeLessThanOrEqual('The songwriter asks: '.length + 2000);
    expect(text).not.toContain('🎵'.repeat(41));
    expect(text).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
  });

  it('the prompt tells the model to wait for ids that earlier changes make', () => {
    expect(APP_HELPER_SYSTEM).toContain('wait for that change\'s result, which gives the new id');
  });

  // Owner, 2026-12-14: an Ask for a song "with lyrics" made a song with empty lines, because two prompt lines and the
  // newSong description said "only words the songwriter gave". No line may tell the model to hold words back when asked.
  it('the prompt and newSong let the model write words when the songwriter asks for them', () => {
    expect(APP_HELPER_SYSTEM).toContain('Write lyric words only when the songwriter asks for them');
    expect(APP_HELPER_SYSTEM).toContain('If the songwriter asked for lyrics, put the words in each line');
    expect(APP_HELPER_SYSTEM).not.toMatch(/unless the songwriter gave/);
    const newSong = catalogTools().find((t) => t.name === 'newSong')!;
    expect(newSong.description).toContain('only if the songwriter asked for them');
  });
});

describe('R3 fuzz with every row kept', () => {
  it('only gives failed entries and never throws', async () => {
    let seed = 777;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const names = CATALOG.map((a) => a.name);
    const ids = [BLUE, OLD, ROAD, 'x', ''];
    const calls = Array.from({ length: 150 }, (_, i) => {
      const input: Record<string, unknown> = {};
      for (const f of ['songId', 'albumId', 'name', 'title', 'key', 'bpm', 'text', 'songIds', 'at', 'to']) if (rnd() < 0.4) input[f] = rnd() < 0.5 ? ids[Math.floor(rnd() * ids.length)] : rnd() < 0.5 ? Math.floor(rnd() * 5) : [ids[Math.floor(rnd() * ids.length)]];
      return { id: `c${i}`, name: names[Math.floor(rnd() * names.length)]!, input };
    });
    const state = fixtureLibrary();
    const out = await askHelper(base(fakeToolProvider([{ ok: true, text: '', stop: 'tool_use', toolCalls: calls }, toolEnd('ok')]), 'x', state));
    if (!out.ok) throw new Error(out.code);
    const kept = out.rows.map((r) => ({ ...r, keep: true }));
    const applied = applyProposal(state, kept, { now: NOW, makeId }, out.base);
    expect(applied.applied.length + applied.failed.length).toBe(kept.length);
    for (const f of applied.failed) expect(typeof f.reason).toBe('string');
  });
});

describe('read tool fixes', () => {
  it('readSong puts the ids before the ChordPro, and a cut never splits an emoji', () => {
    const state = fixtureLibrary();
    const r = runReadTool('readSong', { songId: BLUE }, state, { now: NOW });
    if (!r.ok) throw new Error(r.reason);
    expect(r.text.startsWith('Ids')).toBe(true);
    const song = state.songs.find((s) => s.id === BLUE)!;
    const sec = Object.values(song.sections)[0]!;
    const big = { ...state, songs: [{ ...song, sections: { ...song.sections, [sec.id]: { ...sec, lines: [{ ...sec.lines[0]!, text: '🎵'.repeat(30_000) }] } } }] };
    const cutOut = runReadTool('readSong', { songId: BLUE }, big, { now: NOW });
    if (!cutOut.ok) throw new Error(cutOut.reason);
    expect(cutOut.text).toContain('(Cut: too long');
    expect(cutOut.text).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
  });

  it('listSongs survives a song with no valid updatedAt', () => {
    const state = fixtureLibrary();
    const odd = { ...state, songs: state.songs.map((s) => ({ ...s, updatedAt: NaN })) };
    expect(runReadTool('listSongs', {}, odd, { now: NOW }).ok).toBe(true);
  });
});
