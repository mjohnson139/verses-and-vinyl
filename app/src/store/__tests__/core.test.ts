import { createSong, makeVersion, parseVersion } from '@verses-and-vinyl/domain';
import type { Album, Band, Song, Version } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { createStore } from '../core';
import type { Store } from '../core';
import { createFakeFs, Killed } from './fakeFs';

const ROOT = '/data';
const NOW = 5000;

function makeSong(id: string, title: string, updatedAt: number): Song {
  let n = 0;
  const song = createSong(updatedAt, () => `${id}-${n++}`);
  return { ...song, id, title };
}

function makeVer(song: Song, id: string, at: number): Version {
  return makeVersion(song, `v ${id}`, 'you', at, () => id);
}

function setup() {
  const fake = createFakeFs();
  const open = (): Store => createStore(fake.fs, ROOT, { now: () => NOW });
  return { ...fake, open, store: open() };
}

/** The row summary of a song from `makeSong`: one empty verse. */
const BLANK = { firstLine: '', parts: 1, chords: 0 };
const songFile = (id: string) => `${ROOT}/songs/${id}.json`;
const versionFile = (s: string, v: string) => `${ROOT}/versions/${s}/${v}.json`;
const quarantined = (files: Map<string, string>) => [...files.keys()].filter((k) => k.startsWith(`${ROOT}/quarantine/`));
const leftoverTmp = (files: Map<string, string>) => [...files.keys()].filter((k) => k.endsWith('.tmp'));
const versionFiles = (files: Map<string, string>, s: string) =>
  [...files.keys()].filter((k) => k.startsWith(`${ROOT}/versions/${s}/`) && k.endsWith('.json'));

describe('songs', () => {
  it('round-trips a song and lists newest first with titles', async () => {
    const { store } = setup();
    const a = makeSong('a', 'Old', 100);
    const b = makeSong('b', 'New', 200);
    await store.saveSong(a);
    await store.saveSong(b);
    expect(await store.loadSong('a')).toEqual(a);
    expect(await store.listSongs()).toEqual([
      { id: 'b', title: 'New', updatedAt: 200, ...BLANK, createdAt: 200 },
      { id: 'a', title: 'Old', updatedAt: 100, ...BLANK, createdAt: 100 },
    ]);
  });

  it('strips one trailing slash from the root', async () => {
    const t = setup();
    const store = createStore(t.fs, `${ROOT}/`);
    await store.saveSong(makeSong('a', 'A', 1));
    expect(t.files.has(songFile('a'))).toBe(true);
  });

  it.each([
    ['missing', undefined],
    ['garbage', 'not json {'],
    ['the wrong shape', JSON.stringify([{ id: 1 }])],
  ])('rebuilds the index when it is %s', async (_name, content) => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'A', 100));
    await t.store.saveSong(makeSong('b', 'B', 200));
    t.files.delete(`${ROOT}/index.json.bak`); // recovery would put a lone backup back
    if (content === undefined) t.files.delete(`${ROOT}/index.json`);
    else t.files.set(`${ROOT}/index.json`, content);
    const list = await t.open().listSongs();
    expect(list.map((e) => e.id)).toEqual(['b', 'a']);
    expect(JSON.parse(t.files.get(`${ROOT}/index.json`)!)).toEqual(list);
  });

  it('deletes into a tombstone, keeps versions, and a save brings it back', async () => {
    const t = setup();
    const a = makeSong('a', 'A', 100);
    await t.store.saveSong(a);
    await t.store.saveVersion('a', makeVer(a, 'v1', 1));
    await t.store.deleteSong('a');
    expect(await t.store.loadSong('a')).toBeNull();
    expect(await t.store.listSongs()).toEqual([]);
    expect(JSON.parse(t.files.get(songFile('a'))!)).toMatchObject({ id: 'a', deleted: true, updatedAt: NOW });
    expect(await t.store.listVersions('a')).toHaveLength(1);
    await t.store.saveSong(a);
    expect(await t.store.loadSong('a')).toEqual(a);
    expect((await t.store.listSongs()).map((e) => e.id)).toEqual(['a']);
  });

  it('runs two saves queued back to back; the second wins', async () => {
    const t = setup();
    await Promise.all([t.store.saveSong(makeSong('a', 'First', 1)), t.store.saveSong(makeSong('a', 'Second', 2))]);
    expect((await t.store.loadSong('a'))?.title).toBe('Second');
    expect(await t.store.listSongs()).toEqual([{ id: 'a', title: 'Second', updatedAt: 2, ...BLANK, createdAt: 1 }]);
  });

  it('keeps going after a failed op', async () => {
    const t = setup();
    t.killAt(t.steps() + 1);
    await expect(t.store.saveSong(makeSong('a', 'A', 1))).rejects.toBeInstanceOf(Killed);
    t.killAt(null);
    await t.store.saveSong(makeSong('b', 'B', 2));
    expect((await t.store.loadSong('b'))?.title).toBe('B');
  });
});

describe('versions', () => {
  it('keeps the latest 60, deletes the files that fall off, lists newest first', async () => {
    const t = setup();
    const a = makeSong('a', 'A', 1);
    const ids = Array.from({ length: 61 }, (_, i) => `r${((i * 37 + 11) % 61).toString(36)}x${i}`.split('').reverse().join(''));
    for (let i = 0; i < 61; i++) await t.store.saveVersion('a', makeVer(a, ids[i]!, 1000 + i));
    expect(versionFiles(t.files, 'a')).toHaveLength(60);
    expect(t.files.has(versionFile('a', ids[0]!))).toBe(false);
    expect(t.files.has(`${versionFile('a', ids[0]!)}.bak`)).toBe(false);
    const list = await t.store.listVersions('a');
    expect(list.map((v) => v.at)).toEqual(Array.from({ length: 60 }, (_, i) => 1060 - i));
  });

  it('quarantines a bad version file and lists the rest', async () => {
    const t = setup();
    const a = makeSong('a', 'A', 1);
    await t.store.saveVersion('a', makeVer(a, 'good', 10));
    await t.store.saveVersion('a', makeVer(a, 'bad', 20));
    t.files.set(versionFile('a', 'bad'), '{"id": "ba');
    const list = await t.open().listVersions('a');
    expect(list.map((v) => v.id)).toEqual(['good']);
    expect(quarantined(t.files)).toEqual([`${ROOT}/quarantine/versions__a__bad.json.${NOW}`]);
    expect(t.files.has(versionFile('a', 'bad'))).toBe(false);
  });
});

describe('quarantine', () => {
  it('restores from .bak when the song file is truncated', async () => {
    const t = setup();
    const v1 = makeSong('a', 'One', 1);
    await t.store.saveSong(v1);
    await t.store.saveSong({ ...v1, title: 'Two', updatedAt: 2 });
    t.files.set(songFile('a'), '{"id":"a","tit');
    const store = t.open();
    expect(await store.loadSong('a')).toEqual(v1);
    expect(quarantined(t.files)).toEqual([`${ROOT}/quarantine/songs__a.json.${NOW}`]);
    expect(JSON.parse(t.files.get(songFile('a'))!).title).toBe('One');
    expect(await store.listSongs()).toEqual([{ id: 'a', title: 'One', updatedAt: 1, ...BLANK, createdAt: 1 }]);
  });

  it('rebuilds from the newest version when there is no .bak', async () => {
    const t = setup();
    const a = makeSong('a', 'Lost', 1);
    await t.store.saveSong(a);
    await t.store.saveVersion('a', makeVer(a, 'old', 10));
    await t.store.saveVersion('a', makeVer({ ...a, title: 'Newest' }, 'new', 20));
    t.files.set(songFile('a'), '');
    const song = await t.open().loadSong('a');
    expect(song).toMatchObject({ id: 'a', title: 'Newest', updatedAt: 20 });
    expect(quarantined(t.files)).toHaveLength(1);
  });

  it('prefers the newest version over a tombstone .bak (a delete being undone)', async () => {
    const t = setup();
    const a = makeSong('a', 'Undone', 1);
    await t.store.saveSong(a);
    await t.store.saveVersion('a', makeVer(a, 'v1', 10));
    await t.store.deleteSong('a');
    await t.store.saveSong(a); // Undo: the tombstone becomes the .bak
    t.files.set(songFile('a'), ''); // a power cut emptied the new file
    expect(await t.open().loadSong('a')).toMatchObject({ id: 'a', title: 'Undone' });
  });

  it('two bad files quarantined in the same millisecond both survive', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'A', 1));
    t.files.set(songFile('a'), 'garbage 1');
    let store = t.open();
    await store.loadSong('a');
    t.files.set(songFile('a'), 'garbage 2');
    store = t.open();
    await store.loadSong('a');
    const kept = quarantined(t.files).map((k) => t.files.get(k));
    expect(kept).toEqual(expect.arrayContaining(['garbage 1', 'garbage 2']));
  });

  it('lists an index from an older app with no row summary, and the rescan fills it in', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'A', 1));
    t.files.set(`${ROOT}/index.json`, JSON.stringify([{ id: 'a', title: 'A', updatedAt: 1 }]));
    const store = t.open();
    expect(await store.listSongs()).toEqual([{ id: 'a', title: 'A', updatedAt: 1 }]);
    expect(await store.rescan()).toEqual([{ id: 'a', title: 'A', updatedAt: 1, ...BLANK }]);
    expect(JSON.parse(t.files.get(`${ROOT}/index.json`)!)).toEqual([{ id: 'a', title: 'A', updatedAt: 1, ...BLANK }]);
  });

  it('rebuilds an index whose row summary has the wrong type', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'A', 1));
    t.files.set(`${ROOT}/index.json`, JSON.stringify([{ id: 'a', title: 'A', updatedAt: 1, parts: 'x' }]));
    expect(await t.open().listSongs()).toEqual([{ id: 'a', title: 'A', updatedAt: 1, ...BLANK }]);
  });

  it('gives null with neither, and the rest of the library still lists', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'A', 1));
    await t.store.saveSong(makeSong('b', 'B', 2));
    t.files.set(songFile('a'), 'garbage');
    const store = t.open();
    expect(await store.loadSong('a')).toBeNull();
    expect(await store.rescan()).toEqual([{ id: 'b', title: 'B', updatedAt: 2, ...BLANK, createdAt: 2 }]);
    expect(quarantined(t.files)).toHaveLength(1);
  });

  it('leaves a newer-schema song untouched and unlisted', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'A', 1));
    const newer = JSON.stringify({ id: 'n', title: 'Future', schemaVersion: 2 });
    t.files.set(songFile('n'), newer);
    const store = t.open();
    expect(await store.loadSong('n')).toBeNull();
    expect((await store.rescan()).map((e) => e.id)).toEqual(['a']);
    expect(t.files.get(songFile('n'))).toBe(newer);
    expect(quarantined(t.files)).toEqual([]);
  });
});

describe('launch recovery', () => {
  it('swaps in a complete .tmp, over the file and with no file', async () => {
    const t = setup();
    const a = makeSong('a', 'Old', 1);
    await t.store.saveSong(a);
    const b = makeSong('b', 'Only tmp', 2);
    t.files.set(`${songFile('a')}.tmp`, JSON.stringify({ ...a, title: 'New' }));
    t.files.set(`${songFile('b')}.tmp`, JSON.stringify(b));
    const store = t.open();
    expect((await store.loadSong('a'))?.title).toBe('New');
    expect(await store.loadSong('b')).toEqual(b);
    expect(leftoverTmp(t.files)).toEqual([]);
    expect(JSON.parse(t.files.get(`${songFile('a')}.bak`)!).title).toBe('Old');
  });

  it('removes a truncated .tmp, for songs, the index and versions', async () => {
    const t = setup();
    const a = makeSong('a', 'A', 1);
    await t.store.saveSong(a);
    await t.store.saveVersion('a', makeVer(a, 'v', 5));
    t.files.set(`${songFile('a')}.tmp`, '{"id":"a","ti');
    t.files.set(`${ROOT}/index.json.tmp`, '[{"id"');
    t.files.set(`${versionFile('a', 'v')}.tmp`, '{"id":');
    const store = t.open();
    expect((await store.loadSong('a'))?.title).toBe('A');
    expect(leftoverTmp(t.files)).toEqual([]);
    expect(await store.listVersions('a')).toHaveLength(1);
  });

  it('swaps in a complete index and version .tmp', async () => {
    const t = setup();
    const a = makeSong('a', 'A', 1);
    await t.store.saveSong(a);
    await t.store.saveVersion('a', makeVer(a, 'v', 5));
    const newer = makeVer(a, 'v', 9);
    t.files.set(`${versionFile('a', 'v')}.tmp`, JSON.stringify(newer));
    t.files.set(`${ROOT}/index.json.tmp`, JSON.stringify([{ id: 'a', title: 'Fresh', updatedAt: 3 }]));
    const store = t.open();
    expect((await store.listVersions('a'))[0]?.at).toBe(9);
    expect(await store.listSongs()).toEqual([{ id: 'a', title: 'Fresh', updatedAt: 3 }]);
    expect(leftoverTmp(t.files)).toEqual([]);
  });
});

/** Runs `op` once to count its steps, then once per step with a kill there, and checks after a fresh launch. */
async function killAtEveryStep(
  arrange: (t: ReturnType<typeof setup>) => Promise<void>,
  op: (store: Store) => Promise<void>,
  check: (t: ReturnType<typeof setup>, fresh: Store) => Promise<void>,
) {
  const probe = setup();
  await arrange(probe);
  const before = probe.steps();
  await op(probe.store);
  const total = probe.steps() - before;
  expect(total).toBeGreaterThan(0);

  for (let n = 1; n <= total; n++) {
    const t = setup();
    await arrange(t);
    t.killAt(t.steps() + n);
    await expect(op(t.store), `kill at step ${n}`).rejects.toBeInstanceOf(Killed);
    t.killAt(null);
    const fresh = t.open(); // a fresh launch over the same files
    await check(t, fresh);
    expect(leftoverTmp(t.files), `tmp left after kill at step ${n}`).toEqual([]);
  }
}

describe('kill at every step', () => {
  const oldA = makeSong('a', 'Old title', 100);
  const newA = { ...makeSong('a', 'New title', 200), key: 'G' };
  const arrangeA = async (t: ReturnType<typeof setup>) => {
    await t.store.saveSong(oldA);
  };

  it('saveSong over an existing song', async () => {
    await killAtEveryStep(
      arrangeA,
      (s) => s.saveSong(newA),
      async (_t, fresh) => {
        const loaded = await fresh.loadSong('a');
        expect([oldA, newA]).toContainEqual(loaded);
        const list = await fresh.rescan();
        expect(list).toEqual([{ id: 'a', title: loaded!.title, updatedAt: loaded!.updatedAt, ...BLANK, createdAt: 100 }]);
        expect(await fresh.listSongs()).toEqual(list);
      },
    );
  });

  it('saveSong of a brand-new song', async () => {
    const newB = makeSong('b', 'Brand new', 300);
    await killAtEveryStep(
      arrangeA,
      (s) => s.saveSong(newB),
      async (_t, fresh) => {
        expect(await fresh.loadSong('a')).toEqual(oldA);
        const b = await fresh.loadSong('b');
        expect([null, newB]).toContainEqual(b);
        const ids = (await fresh.rescan()).map((e) => e.id);
        expect(ids).toEqual(b ? ['b', 'a'] : ['a']);
      },
    );
  });

  it('deleteSong', async () => {
    await killAtEveryStep(
      arrangeA,
      (s) => s.deleteSong('a'),
      async (_t, fresh) => {
        const loaded = await fresh.loadSong('a');
        expect([null, oldA]).toContainEqual(loaded);
        const list = await fresh.rescan();
        expect(list.map((e) => e.id)).toEqual(loaded ? ['a'] : []);
      },
    );
  });

  it('saveVersion with 60 versions on disk', async () => {
    const newVersion = makeVer(oldA, 'newest', 5000);
    const arrange = async (t: ReturnType<typeof setup>) => {
      await arrangeA(t);
      for (let i = 0; i < 60; i++) await t.store.saveVersion('a', makeVer(oldA, `old${i}`, 1000 + i));
    };
    await killAtEveryStep(
      arrange,
      (s) => s.saveVersion('a', newVersion),
      async (_t, fresh) => {
        const list = await fresh.listVersions('a');
        expect([60, 61]).toContain(list.length);
        const found = list.find((v) => v.id === 'newest');
        if (found) expect(found).toEqual(newVersion);
        expect(list.map((v) => v.at)).toEqual(list.map((v) => v.at).sort((x, y) => y - x));
      },
    );
  });

  /** Kills a fresh launch's first op at every step, then launches again and checks. */
  async function killFreshLaunchAtEveryStep(
    arrange: (t: ReturnType<typeof setup>) => Promise<void>,
    op: (store: Store) => Promise<unknown>,
    check: (t: ReturnType<typeof setup>, fresh: Store) => Promise<void>,
  ) {
    const probe = setup();
    await arrange(probe);
    const before = probe.steps();
    await op(probe.open());
    const total = probe.steps() - before;
    expect(total).toBeGreaterThan(0);
    for (let n = 1; n <= total; n++) {
      const t = setup();
      await arrange(t);
      t.killAt(t.steps() + n);
      await expect(op(t.open()), `kill at step ${n}`).rejects.toBeInstanceOf(Killed);
      t.killAt(null);
      await check(t, t.open());
      expect(leftoverTmp(t.files), `tmp left after kill at step ${n}`).toEqual([]);
    }
  }

  it('healing a damaged song from its .bak', async () => {
    await killFreshLaunchAtEveryStep(
      async (t) => {
        await t.store.saveSong(oldA);
        await t.store.saveSong(newA);
        t.files.set(songFile('a'), ''); // a power cut emptied the new copy
      },
      (s) => s.loadSong('a'),
      async (t, fresh) => {
        expect(await fresh.loadSong('a')).toEqual(oldA);
        expect(quarantined(t.files).length).toBeLessThanOrEqual(2);
      },
    );
  });

  it('healing a damaged song with no .bak from its newest version', async () => {
    await killFreshLaunchAtEveryStep(
      async (t) => {
        await t.store.saveSong(oldA);
        await t.store.saveVersion('a', makeVer(newA, 'v1', 300));
        t.files.set(songFile('a'), '{"id":"a","ti');
      },
      (s) => s.loadSong('a'),
      async (_t, fresh) => {
        expect(await fresh.loadSong('a')).toMatchObject({ id: 'a', title: 'New title', updatedAt: 300 });
        expect((await fresh.rescan()).map((e) => e.id)).toEqual(['a']);
      },
    );
  });

  it('launch recovery itself, killed and run again', async () => {
    await killFreshLaunchAtEveryStep(
      async (t) => {
        await t.store.saveSong(oldA);
        t.files.set(`${songFile('a')}.tmp`, JSON.stringify(newA)); // a save killed before its swap
        t.files.set(`${ROOT}/index.json.tmp`, '[{"id":"a"'); // and a truncated index write
      },
      (s) => s.listSongs(),
      async (t, fresh) => {
        expect(await fresh.loadSong('a')).toEqual(newA);
        expect(JSON.parse(t.files.get(`${songFile('a')}.bak`)!)).toEqual(oldA);
        expect(await fresh.rescan()).toEqual([{ id: 'a', title: 'New title', updatedAt: 200, ...BLANK, createdAt: 100 }]);
      },
    );
  });

  it('a damaged file never replaces a good .bak', async () => {
    const t = setup();
    await t.store.saveSong(oldA);
    await t.store.saveSong({ ...oldA, title: 'Middle', updatedAt: 150 });
    t.files.set(songFile('a'), ''); // damaged, not read yet
    await t.store.saveSong(newA);
    expect(JSON.parse(t.files.get(`${songFile('a')}.bak`)!)).toEqual(oldA);
    expect(quarantined(t.files)).toHaveLength(1);
  });

  it('a kill during the index write alone leaves the library listing', async () => {
    const t = setup();
    await t.store.saveSong(oldA);
    const before = t.steps();
    await t.store.saveSong(newA);
    const total = t.steps() - before;
    for (let n = total - 3; n <= total; n++) {
      const u = setup();
      await arrangeA(u);
      u.killAt(u.steps() + n);
      await expect(u.store.saveSong(newA)).rejects.toBeInstanceOf(Killed);
      u.killAt(null);
      const fresh = u.open();
      const list = await fresh.listSongs();
      expect(list.map((e) => e.id)).toEqual(['a']);
      expect((await fresh.loadSong('a'))?.title).toBe('New title'); // the song file was already safe
    }
  });
});

describe('written versions parse', () => {
  it('stores what parseVersion reads back', async () => {
    const t = setup();
    const a = makeSong('a', 'A', 1);
    const v = makeVer(a, 'v', 7);
    await t.store.saveVersion('a', v);
    const parsed = parseVersion(t.files.get(versionFile('a', 'v'))!, 'v');
    expect(parsed.ok && parsed.value).toEqual(v);
  });
});

describe('exportSongs', () => {
  it('returns every song as JSON in the stored format, newest first, without deleted songs', async () => {
    const t = setup();
    const a = makeSong('a', 'Old', 100);
    const b = makeSong('b', 'New', 200);
    const c = makeSong('c', 'Gone', 300);
    for (const s of [a, b, c]) await t.store.saveSong(s);
    await t.store.deleteSong('c');
    const out = await t.store.exportSongs();
    expect(out.map((e) => e.id)).toEqual(['b', 'a']);
    expect(out[0]).toMatchObject({ id: 'b', title: 'New', updatedAt: 200 });
    expect(JSON.parse(out[0]!.text)).toEqual(JSON.parse(t.files.get(songFile('b'))!));
    expect(JSON.parse(out[1]!.text)).toEqual(a);
  });

  it('heals a damaged song from its backup copy and exports that', async () => {
    const t = setup();
    const v1 = makeSong('a', 'One', 1);
    await t.store.saveSong(v1);
    await t.store.saveSong({ ...v1, title: 'Two', updatedAt: 2 });
    t.files.set(songFile('a'), '{"id":"a","tit');
    const out = await t.open().exportSongs();
    expect(out.map((e) => JSON.parse(e.text))).toEqual([v1]);
    expect(quarantined(t.files)).toHaveLength(1);
  });

  it('copies a song from a newer app as it is, so the backup keeps it', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'Mine', 100));
    const newer = JSON.stringify({ id: 'z', title: 'From the future', updatedAt: 50, schemaVersion: 999, shape: 'unknown' });
    t.files.set(songFile('z'), newer);
    const out = await t.open().exportSongs();
    expect(out.map((e) => e.id)).toEqual(['a', 'z']);
    expect(out[1]).toEqual({ id: 'z', title: 'From the future', updatedAt: 50, text: newer });
    expect(t.files.get(songFile('z'))).toBe(newer);
  });

  it('leaves out leftovers that are not song files', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'One', 1));
    await t.store.saveSong(makeSong('a', 'Two', 2)); // leaves a.json.bak
    expect((await t.store.exportSongs()).map((e) => e.title)).toEqual(['Two']);
  });
});

describe('createdAt in the index', () => {
  it('a new song gets its updatedAt; a later save keeps the first value', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'One', 100));
    await t.store.saveSong(makeSong('a', 'Two', 300));
    expect(await t.store.listSongs()).toEqual([{ id: 'a', title: 'Two', updatedAt: 300, ...BLANK, createdAt: 100 }]);
  });

  it('an older song with no createdAt stays without one when saved', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'One', 100));
    t.files.set(`${ROOT}/index.json`, JSON.stringify([{ id: 'a', title: 'One', updatedAt: 100 }]));
    await t.store.saveSong(makeSong('a', 'Two', 200));
    expect(await t.open().listSongs()).toEqual([{ id: 'a', title: 'Two', updatedAt: 200 , ...BLANK}]);
  });

  it('an undo of a delete does not make the song new', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'One', 100));
    await t.store.deleteSong('a');
    await t.store.saveSong(makeSong('a', 'One', 500));
    expect(await t.store.listSongs()).toEqual([{ id: 'a', title: 'One', updatedAt: 500 , ...BLANK}]);
  });

  it('accepts an index row with no createdAt and rejects a bad one', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'One', 100));
    t.files.set(`${ROOT}/index.json`, JSON.stringify([{ id: 'a', title: 'Cached', updatedAt: 100 }]));
    expect((await t.open().listSongs())[0]!.title).toBe('Cached');
    t.files.set(`${ROOT}/index.json`, JSON.stringify([{ id: 'a', title: 'Cached', updatedAt: 100, createdAt: 'x' }]));
    expect((await t.open().listSongs())[0]!.title).toBe('One'); // rebuilt from the song files
  });

  it('rescan and a rebuilt index keep createdAt, and rescan does not rewrite an index that is right', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('a', 'One', 100));
    await t.store.saveSong(makeSong('a', 'Two', 200));
    const store = t.open();
    const before = t.steps();
    expect(await store.rescan()).toEqual([{ id: 'a', title: 'Two', updatedAt: 200, ...BLANK, createdAt: 100 }]);
    expect(t.steps()).toBe(before);
    t.files.set(songFile('a'), JSON.stringify(makeSong('a', 'Three', 400))); // changed outside: the index is stale
    expect(await store.rescan()).toEqual([{ id: 'a', title: 'Three', updatedAt: 400, ...BLANK, createdAt: 100 }]);
  });
});

const makeAlbum = (id: string, name: string, over: Partial<Album> = {}): Album => ({
  id,
  name,
  color: 'violet',
  trackIds: ['s1', 's2'],
  updatedAt: 10,
  schemaVersion: 1,
  ...over,
});
const albumFile = (id: string) => `${ROOT}/albums/${id}.json`;

describe('albums', () => {
  it('refuses an id that is not safe as a file name, and writes nothing', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('abc', 'Words', 1));
    const song = t.files.get(songFile('abc'));
    await expect(t.store.saveAlbum(makeAlbum('../songs/abc', 'Bad'))).rejects.toThrow();
    await t.store.deleteAlbum('../songs/abc');
    expect(t.files.get(songFile('abc'))).toBe(song);
    expect(await t.store.listAlbums()).toEqual([]);
  });

  it('uses the file name as the id when the inner id differs', async () => {
    const t = setup();
    t.files.set(albumFile('a'), JSON.stringify(makeAlbum('other', 'Moved')));
    expect((await t.store.listAlbums()).map((x) => x.id)).toEqual(['a']);
  });

  it('saves, lists sorted by name, and reloads with a new store on the same files', async () => {
    const t = setup();
    const b = makeAlbum('b', 'Bravo');
    const a = makeAlbum('a', 'alpha', { color: 'gold', trackIds: ['s2', 's1'] });
    await t.store.saveAlbum(b);
    await t.store.saveAlbum(a);
    expect(await t.store.listAlbums()).toEqual([a, b]);
    expect(await t.open().listAlbums()).toEqual([a, b]);
  });

  it('deletes with a tombstone, not listed, and leaves songs alone', async () => {
    const t = setup();
    await t.store.saveSong(makeSong('s1', 'Song', 1));
    await t.store.saveAlbum(makeAlbum('a', 'Gone'));
    await t.store.deleteAlbum('a');
    expect(JSON.parse(t.files.get(albumFile('a'))!)).toEqual({ id: 'a', deleted: true, updatedAt: NOW, schemaVersion: 1 });
    expect(await t.open().listAlbums()).toEqual([]);
    expect((await t.store.exportAlbums())).toEqual([]);
    expect(await t.store.loadSong('s1')).not.toBeNull();
    await t.store.saveAlbum(makeAlbum('a', 'Back')); // an undo overwrites the tombstone
    expect((await t.store.listAlbums()).map((x) => x.name)).toEqual(['Back']);
  });

  it('heals a damaged file from .bak', async () => {
    const t = setup();
    const v1 = makeAlbum('a', 'One');
    await t.store.saveAlbum(v1);
    await t.store.saveAlbum({ ...v1, name: 'Two', updatedAt: 11 });
    t.files.set(albumFile('a'), '{"id":"a","na');
    expect(await t.open().listAlbums()).toEqual([v1]);
    expect(quarantined(t.files)).toHaveLength(1);
    expect(JSON.parse(t.files.get(albumFile('a'))!)).toEqual(v1);
  });

  it('quarantines a damaged file with no .bak and does not throw; other albums still list', async () => {
    const t = setup();
    await t.store.saveAlbum(makeAlbum('ok', 'Fine'));
    t.files.set(albumFile('bad'), '{"id":"bad","na');
    t.files.set(albumFile('noid'), JSON.stringify({ name: 'No id', trackIds: [] }));
    expect((await t.open().listAlbums()).map((x) => x.id)).toEqual(['ok']);
    expect(quarantined(t.files)).toHaveLength(2);
    expect(t.files.has(albumFile('bad'))).toBe(false);
  });

  it('leaves a file from a newer app alone, and saveAlbum and deleteAlbum do not write over it', async () => {
    const t = setup();
    const newer = JSON.stringify({ id: 'z', name: 'From the future', updatedAt: 5, schemaVersion: 99, trackIds: [] });
    t.files.set(albumFile('z'), newer);
    const store = t.open();
    expect(await store.listAlbums()).toEqual([]);
    await store.saveAlbum(makeAlbum('z', 'Mine'));
    await store.deleteAlbum('z');
    expect(t.files.get(albumFile('z'))).toBe(newer);
    expect(await store.exportAlbums()).toEqual([{ id: 'z', name: 'From the future', updatedAt: 5, text: newer }]);
  });

  it('exports live albums as file text, sorted by name', async () => {
    const t = setup();
    const a = makeAlbum('a', 'Alpha');
    await t.store.saveAlbum(makeAlbum('b', 'Bravo'));
    await t.store.saveAlbum(a);
    const out = await t.store.exportAlbums();
    expect(out.map((e) => e.name)).toEqual(['Alpha', 'Bravo']);
    expect(JSON.parse(out[0]!.text)).toEqual(a);
  });

  it('recovers from a kill at every step of saving over an album', async () => {
    const oldA = makeAlbum('a', 'Old');
    const newA = makeAlbum('a', 'New', { updatedAt: 20 });
    await killAtEveryStep(
      async (t) => t.store.saveAlbum(oldA),
      (s) => s.saveAlbum(newA),
      async (_t, fresh) => {
        const list = await fresh.listAlbums();
        expect(list).toHaveLength(1);
        expect([oldA, newA]).toContainEqual(list[0]);
      },
    );
  });

  it('recovers from a kill at every step of saving a new album', async () => {
    const other = makeAlbum('o', 'Other');
    await killAtEveryStep(
      async (t) => t.store.saveAlbum(other),
      (s) => s.saveAlbum(makeAlbum('n', 'New')),
      async (_t, fresh) => {
        const ids = (await fresh.listAlbums()).map((a) => a.id);
        expect(ids).toContain('o');
        expect(ids.length).toBeGreaterThanOrEqual(1);
      },
    );
  });
});

const makeBand = (id: string, name: string, over: Partial<Band> = {}): Band => ({
  id,
  name,
  players: [{ instrument: 'banjo' }],
  createdAt: 1,
  updatedAt: 10,
  schemaVersion: 1,
  ...over,
});
const bandFile = (id: string) => `${ROOT}/bands/${id}.json`;

describe('bands', () => {
  it('R4: saves, lists sorted by name, and reloads with a new store on the same files', async () => {
    const t = setup();
    const b = makeBand('b', 'Bravo');
    const a = makeBand('a', 'alpha');
    await t.store.saveBand(b);
    await t.store.saveBand(a);
    expect(await t.open().listBands()).toEqual([a, b]);
    const out = await t.store.exportBands();
    expect(out.map((e) => e.name)).toEqual(['alpha', 'Bravo']);
    expect(JSON.parse(out[0]!.text)).toEqual(a);
  });

  it('R4: deletes with a tombstone that is listed as deleted only', async () => {
    const t = setup();
    await t.store.saveBand(makeBand('a', 'Gone'));
    await t.store.deleteBand('a');
    expect(JSON.parse(t.files.get(bandFile('a'))!)).toEqual({ id: 'a', deleted: true, updatedAt: NOW, schemaVersion: 1 });
    expect(await t.open().listBands()).toEqual([]);
    expect(await t.store.exportBands()).toEqual([]);
    expect(await t.store.listDeletedBands()).toEqual([{ id: 'a', updatedAt: NOW }]);
  });

  it('heals a damaged band file from .bak', async () => {
    const t = setup();
    const v1 = makeBand('a', 'One');
    await t.store.saveBand(v1);
    await t.store.saveBand({ ...v1, name: 'Two', updatedAt: 11 });
    t.files.set(bandFile('a'), '{"id":"a","na');
    expect(await t.open().listBands()).toEqual([v1]);
    expect(quarantined(t.files)).toHaveLength(1);
  });

  it('quarantines a damaged band file with no .bak and does not throw', async () => {
    const t = setup();
    await t.store.saveBand(makeBand('ok', 'Fine'));
    t.files.set(bandFile('bad'), '{"id":"bad","na');
    expect((await t.open().listBands()).map((x) => x.id)).toEqual(['ok']);
    expect(quarantined(t.files)).toHaveLength(1);
  });

  it('never writes over a band file from a newer app, and copies it raw', async () => {
    const t = setup();
    const newer = JSON.stringify({ id: 'z', name: 'Future', updatedAt: 5, schemaVersion: 99, players: [] });
    t.files.set(bandFile('z'), newer);
    const store = t.open();
    await store.saveBand(makeBand('z', 'Mine'));
    await store.deleteBand('z');
    expect(await store.listBands()).toEqual([]);
    expect(t.files.get(bandFile('z'))).toBe(newer);
    expect(await store.exportBands()).toEqual([{ id: 'z', name: 'Future', updatedAt: 5, text: newer }]);
  });

  it('refuses an id that is not safe as a file name', async () => {
    const t = setup();
    await expect(t.store.saveBand(makeBand('../x', 'Bad'))).rejects.toThrow();
  });
});
