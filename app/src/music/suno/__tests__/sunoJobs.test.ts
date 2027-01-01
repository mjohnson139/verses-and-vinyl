import { describe, expect, it } from 'vitest';
import { createDemoStore, createMemoryDemoFiles } from '../../demoStore';
import { SunoError } from '../sunoClient';
import { createSunoJobs, JOB_MESSAGES, KEY_MS } from '../sunoJobs';

const request = { title: 'Crown', style: 'folk', instrumental: true };
const sound = { key: 'G', bpm: 90 } as never;

function setup() {
  const files = createMemoryDemoFiles();
  const store = createDemoStore(files, '/r');
  const keys: string[] = [];
  const s = { now: 1000, answer: async (): Promise<string[]> => ['a', 'b'] };
  let n = 0;
  const make = () => createSunoJobs({ store, create: (_, key) => (keys.push(key), s.answer()), now: () => s.now, newId: () => `k${++n}` });
  return { files, store, keys, s, make, jobs: make() };
}
const fail = (e: unknown) => async (): Promise<string[]> => Promise.reject(e);

describe('Suno requests (S4, S5, S8)', () => {
  it('lists two takes and clears the request', async () => {
    const t = setup();
    expect(await t.jobs.start('s1', request, sound)).toBeNull();
    expect(t.store.list('s1').map((d) => [d.id, d.suno?.take])).toEqual([['a', 1], ['b', 2]]);
    expect(t.jobs.state('s1')).toBeNull();
  });

  it('sends nothing more while a request is open, also from a new screen', async () => {
    const t = setup();
    let done = (_: string[]) => {};
    t.s.answer = () => new Promise((r) => (done = r));
    const first = t.jobs.start('s1', request, sound);
    expect(t.jobs.state('s1')).toBe('sending');
    await t.jobs.start('s1', request, sound);
    await t.jobs.check('s1');
    expect(t.keys).toEqual(['k1']);
    done(['a', 'b']);
    await first;
  });

  it('keeps the key through a lost answer, failed checks and a restart of the app', async () => {
    const t = setup();
    t.s.answer = fail(new SunoError('offline', '', true));
    expect(await t.jobs.start('s1', request, sound)).toBe(JOB_MESSAGES.unknown);
    for (const code of ['offline', 'rate_limited', 'signed_out', 'failed'] as const) {
      t.s.answer = fail(new SunoError(code));
      await t.jobs.check('s1');
      expect(t.jobs.state('s1')).toBe('unknown');
    }
    const after = t.make();
    expect(after.state('s1')).toBe('unknown');
    // No new paid request while the old one has no result.
    await after.start('s1', request, sound);
    t.s.answer = async () => ['a', 'b'];
    expect(await after.check('s1')).toBeNull();
    expect(new Set(t.keys)).toEqual(new Set(['k1']));
    expect(t.store.list('s1')).toHaveLength(2);
  });

  it('a kill during the request leaves it to check', async () => {
    const t = setup();
    t.s.answer = () => new Promise(() => {});
    void t.jobs.start('s1', request, sound);
    expect(t.make().state('s1')).toBe('unknown');
  });

  it('a clear no on the first send clears it', async () => {
    const t = setup();
    t.s.answer = fail(new SunoError('no_credits'));
    expect(await t.jobs.start('s1', request, sound)).toContain('credits');
    expect(t.jobs.state('s1')).toBeNull();
  });

  it('a full disk: sends nothing if the request cannot be saved, and keeps it if the takes cannot be saved', async () => {
    const t = setup();
    const write = t.files.writeText;
    const full = () => {
      throw new Error('full');
    };
    t.files.writeText = full;
    expect(await t.jobs.start('s1', request, sound)).toBe(JOB_MESSAGES.notSent);
    expect(t.keys).toEqual([]);
    t.files.writeText = write;
    t.s.answer = async () => {
      t.files.writeText = full;
      return ['a', 'b'];
    };
    expect(await t.jobs.start('s1', request, sound)).toBe(JOB_MESSAGES.notSaved);
    t.files.writeText = write;
    t.s.answer = async () => ['a', 'b'];
    expect(await t.jobs.check('s1')).toBeNull();
    expect(t.store.list('s1')).toHaveLength(2);
    expect(new Set(t.keys).size).toBe(1);
  });

  it('does not send an old key again', async () => {
    const t = setup();
    t.s.answer = fail(new SunoError('offline', '', true));
    await t.jobs.start('s1', request, sound);
    t.s.now += KEY_MS + 1;
    expect(await t.jobs.check('s1')).toBe(JOB_MESSAGES.old);
    expect(t.keys).toHaveLength(1);
    expect(t.jobs.state('s1')).toBeNull();
  });
});
