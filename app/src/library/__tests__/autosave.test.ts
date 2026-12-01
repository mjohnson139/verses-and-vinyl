import { createSong } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { createAutosave } from '../autosave';
import type { SaveStatus, Timers } from '../autosave';

/** Timers we advance by hand. */
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const due = new Map<number, { at: number; fn: () => void }>();
  const timers: Timers = {
    set(fn, ms) {
      due.set(++seq, { at: now + ms, fn });
      return seq;
    },
    clear(h) {
      due.delete(h as number);
    },
  };
  async function advance(ms: number) {
    now += ms;
    for (;;) {
      const next = [...due.entries()].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      due.delete(next[0]);
      next[1].fn();
      await settle();
    }
    await settle();
  }
  return { timers, advance };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

function titled(song: Song, title: string): Song {
  return { ...song, title };
}

function setup(save?: (s: Song) => Promise<void>) {
  const writes: string[] = [];
  const statuses: SaveStatus[] = [];
  const t = fakeTimers();
  const auto = createAutosave({
    save: save ?? (async (s) => void writes.push(s.title)),
    timers: t.timers,
    delayMs: 700,
    retryMs: 3000,
    onStatus: (s) => statuses.push(s),
  });
  return { auto, writes, statuses, advance: t.advance };
}

describe('autosave', () => {
  const song = createSong(0);

  it('hasUnsaved: true until a copy is on disk, and still true after a flush that failed', async () => {
    const ok = setup();
    expect(ok.auto.hasUnsaved()).toBe(false);
    ok.auto.queue(titled(song, 'a'));
    expect(ok.auto.hasUnsaved()).toBe(true);
    await ok.auto.flushAll();
    expect(ok.auto.hasUnsaved()).toBe(false);

    // flushAll resolves even when the disk refuses, so a caller about to reload must ask hasUnsaved.
    const bad = setup(async () => Promise.reject(new Error('disk full')));
    bad.auto.queue(titled(song, 'b'));
    await bad.auto.flushAll();
    expect(bad.auto.hasUnsaved()).toBe(true);
  });

  it('saves the newest copy 700 ms after the last change', async () => {
    const { auto, writes, advance } = setup();
    auto.queue(titled(song, 'a'));
    await advance(500);
    auto.queue(titled(song, 'ab'));
    await advance(500);
    expect(writes).toEqual([]);
    await advance(200);
    expect(writes).toEqual(['ab']);
  });

  it('flushes now when asked, and only once', async () => {
    const { auto, writes, advance } = setup();
    auto.queue(titled(song, 'a'));
    await auto.flushAll();
    expect(writes).toEqual(['a']);
    await advance(5000);
    expect(writes).toEqual(['a']);
  });

  it('saves a change made during a save right after it, newest last', async () => {
    let release!: () => void;
    const writes: string[] = [];
    const { auto } = setup(async (s) => {
      writes.push(s.title);
      if (s.title === 'a') await new Promise<void>((r) => (release = r));
    });
    auto.queue(titled(song, 'a'));
    const first = auto.flush(song.id);
    auto.queue(titled(song, 'ab'));
    auto.queue(titled(song, 'abc'));
    const second = auto.flush(song.id);
    release();
    await Promise.all([first, second]);
    expect(writes).toEqual(['a', 'abc']);
  });

  it('reports saving, then saved', async () => {
    const { auto, statuses } = setup();
    expect(auto.status()).toBe('saved');
    auto.queue(titled(song, 'a'));
    expect(auto.status()).toBe('saving');
    await auto.flushAll();
    expect(statuses).toEqual(['saving', 'saved']);
  });

  it('keeps the copy after a failed save and tries again', async () => {
    let fail = true;
    const writes: string[] = [];
    const { auto, statuses, advance } = setup(async (s) => {
      if (fail) throw new Error('disk full');
      writes.push(s.title);
    });
    auto.queue(titled(song, 'a'));
    await auto.flushAll();
    expect(auto.status()).toBe('error');
    fail = false;
    await advance(3000);
    expect(writes).toEqual(['a']);
    expect(statuses).toEqual(['saving', 'error', 'saving', 'saved']);
  });

  it('keeps a failed copy readable, and one song saving does not hide another failing', async () => {
    const other = createSong(0);
    const { auto } = setup(async (s) => {
      if (s.id === song.id) throw new Error('disk full');
    });
    auto.queue(titled(song, 'mine'));
    await auto.flush(song.id);
    expect(auto.latest(song.id)?.title).toBe('mine');
    auto.queue(titled(other, 'fine'));
    await auto.flush(other.id);
    expect(auto.latest(other.id)).toBeUndefined();
    expect(auto.status()).toBe('error');
  });

  it('discard drops an unsaved copy, so nothing is written', async () => {
    const { auto, writes, advance } = setup();
    auto.queue(titled(song, ''));
    expect(await auto.discard(song.id)).toBe(false);
    await advance(5000);
    await auto.flushAll();
    expect(writes).toEqual([]);
    expect(auto.status()).toBe('saved');
  });

  it('discard waits for a running save and says the song was written', async () => {
    let release!: () => void;
    const { auto } = setup(() => new Promise<void>((r) => (release = r)));
    auto.queue(titled(song, 'a'));
    void auto.flush(song.id);
    let done = false;
    const d = auto.discard(song.id).then((w) => ((done = true), w));
    await settle();
    expect(done).toBe(false);
    release();
    expect(await d).toBe(true);
  });

  it('keeps songs apart', async () => {
    const { auto, writes } = setup();
    const other = createSong(0);
    auto.queue(titled(song, 'one'));
    auto.queue(titled(other, 'two'));
    await auto.flush(other.id);
    expect(writes).toEqual(['two']);
    await auto.flushAll();
    expect(writes).toEqual(['two', 'one']);
  });
});
