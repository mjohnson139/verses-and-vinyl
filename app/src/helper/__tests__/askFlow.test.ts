import { newId, type AppState } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { NotSavedError } from '../askLibrary';
import { UNSAVED_CHANGES } from '../../library/backup';
import { askStep, runApplyFlow, runAskFlow, stepOnto } from '../askFlow';
import { fakeToolProvider, toolEnd, toolUse } from '../chatProvider';
import { ERROR_COPY } from '../songChat';
import { BLUE, fixtureLibrary, NIGHT, NOW, OLD, ROAD } from './fixtures/appHelperAsks';

let n = 0;
const makeId = () => `new${++n}`;
const deps = (provider: ReturnType<typeof fakeToolProvider>, state: AppState = fixtureLibrary()) => ({
  provider,
  loadState: async () => ({ state, unreadable: 0 }),
  createdAt: () => ({}),
  now: () => NOW,
  makeId,
});

describe('runAskFlow', () => {
  it('returns a review with the rows, the dropped count and both states', async () => {
    const provider = fakeToolProvider([
      toolUse([{ name: 'createAlbum', input: { name: 'Mixtape', songIds: [BLUE, NIGHT] } }, { name: 'nonsense', input: {} }]),
      toolEnd('Made it.'),
    ]);
    const out = await runAskFlow(deps(provider), 'make a mixtape', new AbortController().signal);
    if (out.kind !== 'review') throw new Error(out.kind);
    expect(out.review.rows.map((r) => r.name)).toEqual(['createAlbum']);
    expect(out.review.dropped).toBe(1);
    expect(out.review.text).toBe('Made it.');
    expect(provider.requests).toHaveLength(2);
  });

  it('maps a provider code to the song chat copy', async () => {
    const provider = fakeToolProvider([{ ok: false, code: 'rate_limited' }]);
    expect(await runAskFlow(deps(provider), 'x', new AbortController().signal)).toEqual({ kind: 'error', message: ERROR_COPY.rate_limited });
  });

  it('stops when the signal is aborted, with no request after it', async () => {
    const provider = fakeToolProvider([toolEnd('never')]);
    const controller = new AbortController();
    controller.abort();
    expect(await runAskFlow(deps(provider), 'x', controller.signal)).toEqual({ kind: 'stopped' });
    expect(provider.requests).toHaveLength(0);
  });

  it('gives the generic error when loading fails', async () => {
    const provider = fakeToolProvider([toolEnd('x')]);
    const broken = { ...deps(provider), loadState: async () => Promise.reject(new Error('disk')) };
    expect(await runAskFlow(broken, 'x', new AbortController().signal)).toEqual({ kind: 'error', message: ERROR_COPY.failed });
  });
});

describe('runApplyFlow and the undo step', () => {
  async function review(calls: { name: string; input: unknown }[]) {
    const provider = fakeToolProvider([toolUse(calls), toolEnd('ok')]);
    const out = await runAskFlow(deps(provider), 'do it', new AbortController().signal);
    if (out.kind !== 'review') throw new Error(out.kind);
    return out.review;
  }
  const applyDeps = (state: AppState, writes: [AppState, AppState][] = []) => ({
    loadState: async () => ({ state, unreadable: 0 }),
    commit: async (b: AppState, a: AppState) => void writes.push([b, a]),
    now: () => NOW + 10,
    makeId: newId,
  });

  it('applies the kept rows, commits once, and returns one step that undoes and redoes it', async () => {
    const state = fixtureLibrary();
    const r = await review([
      { name: 'createAlbum', input: { name: 'Mixtape', songIds: [BLUE, NIGHT] } },
      { name: 'renameSong', input: { songId: BLUE, title: 'Blue' } },
      { name: 'deleteSong', input: { songId: OLD } },
    ]);
    // The delete starts as Skip; keep it too, so Undo has a deleted song to bring back.
    const rows = r.rows.map((x) => ({ ...x, keep: true }));
    const writes: [AppState, AppState][] = [];
    const out = await runApplyFlow(applyDeps(state, writes), r, rows);
    if (out.kind !== 'applied') throw new Error(out.kind);
    expect(out.applied).toBe(3);
    expect(writes).toHaveLength(1);
    const after = out.after;
    expect(after.albums.some((a) => a.name === 'Mixtape')).toBe(true);
    expect(after.songs.find((s) => s.id === BLUE)?.title).toBe('Blue');
    expect(after.songs.some((s) => s.id === OLD)).toBe(false);
    // Only what changed is in the step.
    expect(out.step.before.songs.map((s) => s.id).sort()).toEqual([BLUE, OLD].sort());
    expect(out.step.after.songs.map((s) => s.id)).toEqual([BLUE]);

    const undone = stepOnto(after, out.step, 'undo');
    expect(undone.albums.map((a) => a.name).sort()).toEqual(state.albums.map((a) => a.name).sort());
    expect(undone.songs.find((s) => s.id === BLUE)?.title).toBe('Blue hours');
    expect(undone.songs.some((s) => s.id === OLD)).toBe(true);
    // The road album lists OLD again, as before (the delete took it off).
    expect(undone.albums.find((a) => a.id === ROAD)).toEqual(state.albums.find((a) => a.id === ROAD));

    const redone = stepOnto(undone, out.step, 'redo');
    expect(redone.albums.map((a) => a.name).sort()).toEqual(after.albums.map((a) => a.name).sort());
    expect(redone.songs.some((s) => s.id === OLD)).toBe(false);
  });

  it('applies nothing when every row is skipped', async () => {
    const r = await review([{ name: 'deleteSong', input: { songId: OLD } }]);
    const writes: [AppState, AppState][] = [];
    expect(await runApplyFlow(applyDeps(fixtureLibrary(), writes), r, r.rows)).toEqual({ kind: 'nothing' });
    expect(writes).toEqual([]);
  });

  it('leaves an item alone when it changed after the step', () => {
    const before = fixtureLibrary();
    const after: AppState = { ...before, songs: before.songs.map((s) => (s.id === BLUE ? { ...s, title: 'Blue', updatedAt: NOW + 1 } : s)) };
    const step = askStep(before, after);
    const edited: AppState = { ...after, songs: after.songs.map((s) => (s.id === BLUE ? { ...s, title: 'Blue and more', updatedAt: NOW + 99 } : s)) };
    expect(stepOnto(edited, step, 'undo').songs.find((s) => s.id === BLUE)?.title).toBe('Blue and more');
    expect(stepOnto(after, step, 'undo').songs.find((s) => s.id === BLUE)?.title).toBe('Blue hours');
  });
});

describe('Ask flow guards', () => {
  const runReview = async (state: AppState, calls: { name: string; input: unknown }[], unreadable = 0) => {
    const provider = fakeToolProvider([toolUse(calls), toolEnd('ok')]);
    const out = await runAskFlow({ ...deps(provider, state), loadState: async () => ({ state, unreadable }) }, 'do it', new AbortController().signal);
    if (out.kind !== 'review') throw new Error(out.kind);
    return out.review;
  };
  const applyDeps = (state: AppState, writes: unknown[] = []) => ({
    loadState: async () => ({ state, unreadable: 0 }),
    commit: async (b: AppState, a: AppState) => void writes.push([b, a]),
    now: () => NOW + 10,
    makeId: newId,
  });

  it('does not start an ask while a save has not gone through', async () => {
    const provider = fakeToolProvider([toolEnd('never')]);
    const d = { ...deps(provider), loadState: async () => Promise.reject(new NotSavedError()) };
    expect(await runAskFlow(d, 'x', new AbortController().signal)).toEqual({ kind: 'error', message: UNSAVED_CHANGES });
    expect(provider.requests).toHaveLength(0);
  });

  it('does not apply while a save has not gone through, and writes nothing', async () => {
    const r = await runReview(fixtureLibrary(), [{ name: 'renameSong', input: { songId: BLUE, title: 'Blue' } }]);
    const writes: unknown[] = [];
    const d = { ...applyDeps(fixtureLibrary(), writes), loadState: async () => Promise.reject(new NotSavedError()) };
    expect(await runApplyFlow(d, r, r.rows)).toEqual({ kind: 'notSaved' });
    expect(writes).toEqual([]);
  });

  it('leaves out kept rows whose song changed, and says how many', async () => {
    const state = fixtureLibrary();
    const r = await runReview(state, [
      { name: 'renameSong', input: { songId: BLUE, title: 'Blue' } },
      { name: 'renameSong', input: { songId: NIGHT, title: 'Night' } },
    ]);
    // BLUE was edited while the helper worked.
    const now: AppState = { ...state, songs: state.songs.map((s) => (s.id === BLUE ? { ...s, title: 'Blue, typed', updatedAt: NOW + 5 } : s)) };
    const out = await runApplyFlow(applyDeps(now), r, r.rows);
    if (out.kind !== 'applied') throw new Error(out.kind);
    expect(out.applied).toBe(1);
    expect(out.skipped).toBe(1);
    expect(out.after.songs.find((s) => s.id === BLUE)?.title).toBe('Blue, typed');
    expect(out.after.songs.find((s) => s.id === NIGHT)?.title).toBe('Night');
  });

  it('applies nothing when every kept row touches a changed song', async () => {
    const state = fixtureLibrary();
    const r = await runReview(state, [{ name: 'renameSong', input: { songId: BLUE, title: 'Blue' } }]);
    const now: AppState = { ...state, songs: state.songs.map((s) => (s.id === BLUE ? { ...s, updatedAt: NOW + 5 } : s)) };
    const writes: unknown[] = [];
    expect(await runApplyFlow(applyDeps(now, writes), r, r.rows)).toEqual({ kind: 'nothing' });
    expect(writes).toEqual([]);
  });

  it('passes the count of unreadable songs to the model and the review', async () => {
    const provider = fakeToolProvider([toolEnd('ok')]);
    const out = await runAskFlow({ ...deps(provider), loadState: async () => ({ state: fixtureLibrary(), unreadable: 2 }) }, 'x', new AbortController().signal);
    if (out.kind !== 'review') throw new Error(out.kind);
    expect(out.review.unreadable).toBe(2);
    expect(provider.requests[0]!.turns[0]).toMatchObject({ text: expect.stringContaining('2 songs could not be read.') });
  });
});
