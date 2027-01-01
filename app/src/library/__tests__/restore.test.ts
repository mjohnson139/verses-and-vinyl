import { createSong, parseStoredSong, snapshotOf } from '@verses-and-vinyl/domain';
import type { Album, Band, IdFactory, Song, Version } from '@verses-and-vinyl/domain';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createStore } from '../../store/core';
import { createMemoryFs } from '../../store/memoryFs';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { UNSAVED_CHANGES, albumBackupFiles, backUpSongs, backupFiles, zipBackup } from '../backup';
import { RESTORE_FAILED, planAlbumRestore, planBandRestore, planRestore, readIncoming, restoreMessage, restoreSongs } from '../restore';
import type { DeviceView, IncomingFile, ReadResult, RestoreDeps } from '../restore';
import type { ExportedSong } from '../../store';

const counter = (prefix = 'n'): IdFactory => {
  let n = 0;
  return () => `${prefix}${++n}`;
};
const NOW = Date.UTC(2026, 11, 2);
const file = (name: string, text: string): IncomingFile => ({ name, bytes: strToU8(text) });
const zipOf = (entries: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, strToU8(v)])));

/** A song with one line of words (and a chord) in its only section. */
function make(id: string, words: string, updatedAt: number): Song {
  const s = createSong(updatedAt, counter(`${id}-`));
  const section = Object.values(s.sections)[0]!;
  section.lines[0] = { id: `${id}-l`, text: words, chords: [{ id: `${id}-c`, symbol: 'Am', offset: 0 }] };
  return { ...s, id, title: `Song ${id}` };
}
const text = (s: Song) => JSON.stringify(s);
const exported = (s: Song): ExportedSong => ({ id: s.id, title: s.title, updatedAt: s.updatedAt, text: text(s) });
const wordsOf = (s: Song) => Object.values(s.sections)[0]!.lines[0]!.text;
const none: DeviceView = { songs: [], versions: {}, locked: [] };
const readOf = (songs: Song[], hadId = true): ReadResult => ({ songs: songs.map((song) => ({ song, hadId })), unreadable: 0, newer: 0 });

const protoText = JSON.stringify({
  v: 1,
  title: 'Old Tune',
  profileId: '',
  bpm: '',
  key: 'G',
  sections: { s1: { id: 's1', kind: 'verse', name: 'Verse 1', lines: [{ id: 'l1', text: 'hello there', chords: [{ id: 'c1', symbol: 'G', offset: 2 }] }] } },
  arrangement: [{ id: 'o1', sectionId: 's1' }],
  updatedAt: 5000,
});

describe('readIncoming', () => {
  it('reads a backup zip round trip: same ids, words and chords', () => {
    const songs = [make('a', 'first words', 1000), make('b', 'second words', 2000)];
    const zip = zipBackup(backupFiles(songs.map(exported), 'My Songs'), NOW);
    const read = readIncoming([{ name: 'My Songs.zip', bytes: zip }]);
    expect(read).toMatchObject({ unreadable: 0, newer: 0 });
    expect(read.songs.map((i) => i.song)).toEqual(songs);
    expect(read.songs.every((i) => i.hadId)).toBe(true);
  });

  it('reads a single song file, with a BOM, and under any name', () => {
    const a = make('a', 'words', 1);
    const read = readIncoming([file('a.json', text(a)), file('b.json', `﻿${text(make('b', 'x', 2))}`), file('song.txt', text(make('c', 'y', 3)))]);
    expect(read.songs.map((i) => i.song.id)).toEqual(['a', 'b', 'c']);
    expect(read.unreadable).toBe(0);
  });

  it('detects a zip by its bytes, whatever the name', () => {
    const bytes = zipOf({ 'x.json': text(make('a', 'w', 1)) });
    expect(readIncoming([{ name: 'backup.dat', bytes }]).songs).toHaveLength(1);
  });

  it('skips folders, macOS litter, dot files and non-json without counting them', () => {
    const bytes = zipSync({
      'f/': new Uint8Array(0),
      '__MACOSX/f/._a.json': strToU8('junk'),
      'f/.DS_Store': strToU8('junk'),
      'f/.hidden.json': strToU8('junk'),
      'f/readme.txt': strToU8('hi'),
      'f/A.JSON': strToU8(text(make('a', 'w', 1))),
    });
    const read = readIncoming([{ name: 'z.zip', bytes }]);
    expect(read.songs.map((i) => i.song.id)).toEqual(['a']);
    expect(read.unreadable).toBe(0);
  });

  it('adds a prototype song with a new id, keeping its chords', () => {
    const read = readIncoming([file('old.json', protoText)], counter('new'));
    expect(read.songs).toHaveLength(1);
    const { song, hadId } = read.songs[0]!;
    expect(hadId).toBe(false);
    expect(song.id).toBe('new1');
    expect(Object.values(song.sections)[0]!.lines[0]!.chords).toMatchObject([{ symbol: 'G', offset: 2 }]);
    expect(song.bpm).toBeNull();
  });

  it('gives a song with an unsafe id a new one', () => {
    const raw = JSON.parse(text(make('a', 'w', 1))) as Record<string, unknown>;
    const read = readIncoming([file('e.json', JSON.stringify({ ...raw, id: '../evil' }))], counter('new'));
    expect(read.songs[0]!.song.id).toBe('new1');
    expect(read.songs[0]!.hadId).toBe(false);
  });

  it('counts junk, bad JSON, arrays, tombstones and corrupt zips as unreadable', () => {
    const read = readIncoming([
      { name: 'a', bytes: new Uint8Array([0, 1, 2, 255, 254]) },
      file('b.json', '{"id": '),
      file('c.json', '[1,2]'),
      file('d.json', JSON.stringify({ id: 'x', deleted: true, updatedAt: 1, schemaVersion: 1 })),
      { name: 'e.zip', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]) },
    ]);
    expect(read).toEqual({ songs: [], unreadable: 5, newer: 0 });
  });

  it('counts a song from a newer app as newer', () => {
    const raw = JSON.parse(text(make('a', 'w', 1))) as Record<string, unknown>;
    const read = readIncoming([file('a.json', JSON.stringify({ ...raw, schemaVersion: 99 }))]);
    expect(read).toEqual({ songs: [], unreadable: 0, newer: 1 });
  });
});

describe('planRestore', () => {
  it('adds songs the device does not have', () => {
    const a = make('a', 'w', 1);
    const plan = planRestore(readOf([a]), none, NOW);
    expect(plan.ops).toEqual([{ kind: 'add', song: a }]);
    expect(plan.counts.added).toBe(1);
  });

  it('never touches a locked id', () => {
    const plan = planRestore(readOf([make('a', 'w', 9)]), { ...none, locked: ['a'] }, NOW);
    expect(plan.ops).toEqual([]);
    expect(plan.counts.unchanged).toBe(1);
  });

  it('replaces with a newer copy after keeping "Your edits"', () => {
    const mine = make('a', 'mine', 100);
    const theirs = make('a', 'theirs', 200);
    const plan = planRestore(readOf([theirs]), { songs: [mine], versions: { a: [] }, locked: [] }, NOW, counter('v'));
    expect(plan.ops).toHaveLength(1);
    const op = plan.ops[0]!;
    expect(op).toMatchObject({ kind: 'replace', song: theirs });
    if (op.kind !== 'replace') throw new Error('unreachable');
    expect(op.before).toMatchObject({ id: 'v1', msg: 'Your edits', by: 'you', at: NOW, snapshot: snapshotOf(mine) });
    expect(plan.counts.updated).toBe(1);
  });

  it('skips the checkpoint when the newest version already matches', () => {
    const mine = make('a', 'mine', 100);
    const top: Version = { id: 'v0', at: 50, by: 'you', msg: 'x', snapshot: snapshotOf(mine) };
    const plan = planRestore(readOf([make('a', 'theirs', 200)]), { songs: [mine], versions: { a: [top] }, locked: [] }, NOW);
    expect(plan.ops[0]).toMatchObject({ kind: 'replace', before: null });
  });

  it('keeps an older copy as a version and leaves the device song', () => {
    const mine = make('a', 'mine', 200);
    const old = make('a', 'old words', 100);
    const device: DeviceView = { songs: [mine], versions: { a: [] }, locked: [] };
    const plan = planRestore(readOf([old]), device, NOW, counter('v'));
    expect(plan.ops).toEqual([
      { kind: 'keep-version', songId: 'a', version: { id: 'v1', at: 100, by: 'device', msg: 'From a backup', snapshot: snapshotOf(old) } },
    ]);
    expect(plan.counts.keptOlder).toBe(1);
    const again = planRestore(readOf([old]), { ...device, versions: { a: [(plan.ops[0] as { version: Version }).version] } }, NOW);
    expect(again.ops).toEqual([]);
    expect(again.counts.unchanged).toBe(1);
  });

  it('dates a kept copy now when it has no time', () => {
    const plan = planRestore(readOf([make('a', 'old', 0)]), { songs: [make('a', 'mine', 5)], versions: {}, locked: [] }, NOW);
    expect(plan.ops[0]).toMatchObject({ kind: 'keep-version', version: { at: NOW } });
  });

  it('treats the same words with another time as unchanged', () => {
    const plan = planRestore(readOf([make('a', 'same', 999)]), { songs: [make('a', 'same', 1)], versions: {}, locked: [] }, NOW);
    expect(plan.ops).toEqual([]);
    expect(plan.counts.unchanged).toBe(1);
  });

  it('knows a prototype song by its content', () => {
    const read = readIncoming([file('old.json', protoText)], counter('new'));
    expect(planRestore(read, none, NOW).counts.added).toBe(1);
    const device: DeviceView = { songs: [read.songs[0]!.song], versions: {}, locked: [] };
    const again = planRestore(readIncoming([file('old.json', protoText)], counter('other')), device, NOW);
    expect(again.ops).toEqual([]);
    expect(again.counts.unchanged).toBe(1);
  });

  it('resolves two copies of one id in one import: the newest ends up saved, every wording kept as a version', () => {
    const newer = make('a', 'newer', 300);
    const older = make('a', 'older', 200);
    const plan = planRestore(readOf([older, newer]), { songs: [make('a', 'mine', 100)], versions: { a: [] }, locked: [] }, NOW, counter('v'));
    expect(plan.ops.map((o) => o.kind)).toEqual(['replace', 'replace']);
    expect(plan.ops[1]).toMatchObject({ song: newer });
    const saved = JSON.stringify(plan.ops);
    for (const w of ['mine', 'older', 'newer']) expect(saved).toContain(w);
  });

  it('keeps the older one as a version when the newer comes first', () => {
    const plan = planRestore(readOf([make('a', 'newer', 300), make('a', 'older', 200)]), none, NOW);
    expect(plan.ops.map((o) => o.kind)).toEqual(['add', 'keep-version']);
  });

  it('copies unreadable and newer counts and does not mutate its inputs', () => {
    const read = { ...readOf([make('a', 'x', 5)]), unreadable: 2, newer: 1 };
    const device: DeviceView = { songs: [make('a', 'y', 1)], versions: { a: [] }, locked: [] };
    const before = JSON.stringify([read, device]);
    const plan = planRestore(read, device, NOW);
    expect(JSON.stringify([read, device])).toBe(before);
    expect(plan.counts).toMatchObject({ unreadable: 2, newer: 1 });
  });
});

describe('restoreMessage', () => {
  const c = { added: 0, updated: 0, keptOlder: 0, unchanged: 0, unreadable: 0, newer: 0 };
  it('says what was done', () => {
    expect(restoreMessage({ ...c, added: 3, updated: 1 })).toBe('Added 3 songs, updated 1');
    expect(restoreMessage({ ...c, added: 1 })).toBe('Added 1 song');
    expect(restoreMessage({ ...c, updated: 2 })).toBe('Updated 2');
    expect(restoreMessage({ ...c, keptOlder: 1 })).toBe('Kept 1 older copy as a version');
    expect(restoreMessage({ ...c, added: 1, keptOlder: 2 })).toBe('Added 1 song, kept 2 older copies as versions');
  });
  it('says when there was nothing to do', () => {
    expect(restoreMessage({ ...c, unchanged: 2 })).toBe('Every song was already here');
    expect(restoreMessage(c)).toBe('No songs in that file');
  });
  it('adds the files it could not use', () => {
    expect(restoreMessage({ ...c, added: 1, unreadable: 2 })).toBe('Added 1 song. Couldn\'t read 2 files');
    expect(restoreMessage({ ...c, unreadable: 1 })).toBe("Couldn't read 1 file");
    expect(restoreMessage({ ...c, newer: 1 })).toBe('1 song needs a newer version of the app');
    expect(restoreMessage({ ...c, unreadable: 1, newer: 2 })).toBe("Couldn't read 1 file. 2 songs need a newer version of the app");
  });
});

/** An in-memory device behind the deps, logging every call. */
function fake(initial: Song[] = [], rawLocked: ExportedSong[] = []) {
  const songs = new Map(initial.map((s) => [s.id, s]));
  const versions = new Map<string, Version[]>();
  const calls: string[] = [];
  const deps: RestoreDeps = {
    saveAll: async () => true,
    exportSongs: async () => [...[...songs.values()].map(exported), ...rawLocked],
    listVersions: async (id) => versions.get(id) ?? [],
    saveSong: async (s) => void (calls.push(`song:${s.id}`), songs.set(s.id, s)),
    saveVersion: async (id, v) => void (calls.push(`version:${id}`), versions.set(id, [v, ...(versions.get(id) ?? [])])),
    now: () => NOW,
    makeId: counter('r'),
  };
  return { songs, versions, calls, deps };
}

describe('restoreSongs', () => {
  it('imports the same backup twice and the second run changes nothing', async () => {
    const zip = zipBackup(backupFiles([make('a', 'one', 1), make('b', 'two', 2)].map(exported), 'F'), NOW);
    const device = fake();
    const first = await restoreSongs([{ name: 'F.zip', bytes: zip }], device.deps);
    expect(first).toEqual({ message: 'Added 2 songs', changed: true });
    device.calls.length = 0;
    const second = await restoreSongs([{ name: 'F.zip', bytes: zip }], device.deps);
    expect(second).toEqual({ message: 'Every song was already here', changed: false });
    expect(device.calls).toEqual([]);
  });

  it('saves the version before the song when it replaces one', async () => {
    const device = fake([make('a', 'mine', 100)]);
    const out = await restoreSongs([file('a.json', text(make('a', 'theirs', 200)))], device.deps);
    expect(out).toEqual({ message: 'Updated 1', changed: true });
    expect(device.calls).toEqual(['version:a', 'song:a']);
    expect(wordsOf(device.songs.get('a')!)).toBe('theirs');
    expect(device.versions.get('a')![0]).toMatchObject({ msg: 'Your edits' });
  });

  it('keeps an older copy as a version and the device song stays', async () => {
    const device = fake([make('a', 'mine', 200)]);
    const out = await restoreSongs([file('a.json', text(make('a', 'old', 100)))], device.deps);
    expect(out.message).toBe('Kept 1 older copy as a version');
    expect(device.calls).toEqual(['version:a']);
    expect(wordsOf(device.songs.get('a')!)).toBe('mine');
  });

  it('never saves over a song from a newer app', async () => {
    const raw = JSON.stringify({ ...make('a', 'future', 1), schemaVersion: 99 });
    const device = fake([], [{ id: 'a', title: '', updatedAt: 1, text: raw }]);
    const out = await restoreSongs([file('a.json', text(make('a', 'old', 100)))], device.deps);
    expect(device.calls).toEqual([]);
    expect(out).toEqual({ message: 'Every song was already here', changed: false });
  });

  it('refuses while something is unsaved', async () => {
    const device = fake();
    const out = await restoreSongs([file('a.json', text(make('a', 'w', 1)))], { ...device.deps, saveAll: async () => false });
    expect(out).toEqual({ message: UNSAVED_CHANGES, changed: false });
    expect(device.calls).toEqual([]);
  });

  it('says it failed when a save throws, and whether anything was changed', async () => {
    const device = fake();
    const boom = { ...device.deps, saveSong: async () => Promise.reject(new Error('disk')) };
    expect(await restoreSongs([file('a.json', text(make('a', 'w', 1)))], boom)).toEqual({ message: RESTORE_FAILED, changed: false });

    const mid = fake([make('a', 'mine', 1)]);
    const out = await restoreSongs([file('a.json', text(make('a', 'theirs', 9)))], { ...mid.deps, saveSong: async () => Promise.reject(new Error('disk')) });
    expect(out).toEqual({ message: RESTORE_FAILED, changed: true });
  });

  it('says so when the file has no songs', async () => {
    expect((await restoreSongs([file('x.json', '[]')], fake().deps)).message).toBe("Couldn't read 1 file");
  });

  it('parses what it saves as the same song', async () => {
    const device = fake();
    await restoreSongs([file('old.json', protoText)], device.deps);
    const saved = [...device.songs.values()][0]!;
    expect(parseStoredSong(text(saved), saved.id).ok).toBe(true);
    expect(saved.id).toBe('r1');
  });
});

describe('albums on restore', () => {
  const album = (id: string, name: string, updatedAt: number, over: Partial<Album> = {}): Album => ({
    id,
    name,
    color: 'gold',
    trackIds: ['a', 'b'],
    updatedAt,
    schemaVersion: 1,
    ...over,
  });

  it('reads album files, alone and in a zip, and never counts them as songs', () => {
    const al = album('x', 'Road', 5);
    const newer = JSON.stringify({ id: 'n', name: 'Future', trackIds: [], schemaVersion: 99 });
    const out = readIncoming(
      [file('Road.json', JSON.stringify(al)), { name: 'F.zip', bytes: zipOf({ 'F/Albums/Road.json': JSON.stringify(album('y', 'Two', 6)), 'F/Albums/n.json': newer, 'F/s.json': text(make('a', 'w', 1)) }) }],
      counter(),
    );
    expect(out.albums).toEqual([al, album('y', 'Two', 6)]);
    expect(out.songs.map((s) => s.song.id)).toEqual(['a']);
    expect(out.newer).toBe(1);
    expect(out.unreadable).toBe(0);
  });

  it('counts an album with an id that is not safe as a file name as unreadable', () => {
    const out = readIncoming([file('Bad.json', JSON.stringify(album('../songs/abc', 'Bad', 1)))]);
    expect(out.albums ?? []).toEqual([]);
    expect(out.unreadable).toBe(1);
  });

  it('counts an album tombstone as unreadable', () => {
    const out = readIncoming([file('t.json', JSON.stringify({ id: 'x', deleted: true, updatedAt: 1, schemaVersion: 1 }))], counter());
    expect(out.albums ?? []).toEqual([]);
    expect(out.unreadable).toBe(1);
  });

  it('plans: add, replace an older one, leave the rest, newer of two copies wins', () => {
    const plan = planAlbumRestore(
      [album('new', 'N', 1), album('old', 'Incoming', 9), album('same', 'S', 5), album('mine', 'Theirs', 3), album('dup', 'v1', 1), album('dup', 'v2', 2)],
      [album('old', 'Device', 5), album('same', 'S', 5), album('mine', 'Mine', 8)],
    );
    expect(plan.save.map((a) => a.name)).toEqual(['N', 'Incoming', 'v2']);
    expect(plan).toMatchObject({ added: 2, updated: 1, unchanged: 2 });
  });

  it('says what happened to albums', () => {
    const c = { added: 0, updated: 0, keptOlder: 0, unchanged: 0, unreadable: 0, newer: 0 };
    expect(restoreMessage({ ...c, albumsAdded: 2 })).toBe('Added 2 albums');
    expect(restoreMessage({ ...c, albumsAdded: 1, albumsUpdated: 1 })).toBe('Added 1 album, updated 1 album');
    expect(restoreMessage({ ...c, added: 1, albumsUpdated: 3 })).toBe('Added 1 song. Updated 3 albums');
    expect(restoreMessage({ ...c, unchanged: 2, albumsAdded: 1 })).toBe('Every song was already here. Added 1 album');
    expect(restoreMessage({ ...c, albumsUnchanged: 1 })).toBe('Every album was already here');
    expect(restoreMessage(c)).toBe('No songs in that file');
  });

  it('round-trips songs and albums through a backup into an empty store', async () => {
    const source = createFakeFs();
    const from = createStore(source.fs, '/data', { now: () => 1 });
    const s1 = make('s1', 'first', 10);
    const s2 = make('s2', 'second', 20);
    await from.saveSong(s1);
    await from.saveSong(s2);
    const road = album('al1', 'Road songs', 30, { color: 'violet', trackIds: ['s2', 's1'] });
    const home = album('al2', 'Home', 40, { color: 'green', trackIds: ['s1'] });
    await from.saveAlbum(road);
    await from.saveAlbum(home);
    const folder = 'My Songs 2026-12-02';
    const zip = zipBackup([...backupFiles(await from.exportSongs(), folder), ...albumBackupFiles(await from.exportAlbums(), folder)], NOW);

    const target = createFakeFs();
    const to = createStore(target.fs, '/data', { now: () => 1 });
    const out = await restoreSongs([{ name: 'F.zip', bytes: zip }], {
      saveAll: async () => true,
      exportSongs: () => to.exportSongs(),
      listVersions: (id) => to.listVersions(id),
      saveSong: (song) => to.saveSong(song),
      saveVersion: (id, v) => to.saveVersion(id, v),
      listAlbums: () => to.listAlbums(),
      saveAlbum: (a) => to.saveAlbum(a),
      now: () => NOW,
    });
    expect(out).toEqual({ message: 'Added 2 songs. Added 2 albums', changed: true });
    expect(await to.listAlbums()).toEqual(await from.listAlbums());
    expect(await to.listAlbums()).toEqual([home, road]);
  });

  it('brings in a file of only albums, and skips albums when the deps cannot save them', async () => {
    const saved: Album[] = [];
    const base = { ...fake().deps, listAlbums: async () => [] as Album[], saveAlbum: async (a: Album) => void saved.push(a) };
    const files = [file('a.json', JSON.stringify(album('x', 'Road', 5)))];
    expect(await restoreSongs(files, base)).toEqual({ message: 'Added 1 album', changed: true });
    expect(saved).toHaveLength(1);
    expect((await restoreSongs(files, fake().deps)).changed).toBe(false);
  });
});

describe('R4: bands in a restore', () => {
  const band = (id: string, name: string, updatedAt: number): Band => ({ id, name, players: [{ instrument: 'banjo' }], createdAt: 1, updatedAt, schemaVersion: 1 });
  const storeAt = (at: number) => createStore(createMemoryFs(), '/data', { now: () => at });
  type S = ReturnType<typeof storeAt>;

  async function backupOf(from: S): Promise<IncomingFile> {
    let bytes: Uint8Array = new Uint8Array();
    await from.saveSong(make('s1', 'words', 10));
    await backUpSongs({
      saveAll: async () => true,
      exportSongs: () => from.exportSongs(),
      exportBands: () => from.exportBands(),
      share: async (_n, b) => void (bytes = b),
      now: () => NOW,
    });
    return { name: 'B.zip', bytes };
  }
  const restoreInto = (to: S, f: IncomingFile) =>
    restoreSongs([f], {
      saveAll: async () => true,
      exportSongs: () => to.exportSongs(),
      listVersions: (id) => to.listVersions(id),
      saveSong: (s) => to.saveSong(s),
      saveVersion: (id, v) => to.saveVersion(id, v),
      listBands: () => to.listBands(),
      saveBand: (b) => to.saveBand(b),
      listDeletedBands: () => to.listDeletedBands(),
      now: () => NOW,
    });
  async function backupWith(b: Band) {
    const from = storeAt(1);
    await from.saveBand(b);
    return backupOf(from);
  }

  it('R4: a backup brings a band back into an empty device', async () => {
    const to = storeAt(1);
    const b = band('b1', 'Porch', 20);
    expect(await restoreInto(to, await backupWith(b))).toEqual({ message: 'Added 1 song. Added 1 band', changed: true });
    expect(await to.listBands()).toEqual([b]);
  });

  it('R4: replaces an older device copy', async () => {
    const to = storeAt(1);
    await to.saveBand(band('b1', 'Old', 10));
    await restoreInto(to, await backupWith(band('b1', 'New', 20)));
    expect((await to.listBands()).map((b) => b.name)).toEqual(['New']);
  });

  it('R4: keeps a newer device copy', async () => {
    const to = storeAt(1);
    await to.saveBand(band('b1', 'Mine', 30));
    await restoreInto(to, await backupWith(band('b1', 'Theirs', 20)));
    expect((await to.listBands()).map((b) => b.name)).toEqual(['Mine']);
  });

  it.each([20, 25])('R4: a band deleted at %i stays deleted against a copy from 20', async (deletedAt) => {
    const to = storeAt(deletedAt);
    await to.saveBand(band('b1', 'Porch', 5));
    await to.deleteBand('b1');
    await restoreInto(to, await backupWith(band('b1', 'Porch', 20)));
    expect(await to.listBands()).toEqual([]);
    expect(await to.listDeletedBands()).toEqual([{ id: 'b1', updatedAt: deletedAt }]);
  });

  it('R5: a song added from a backup loses its link to a deleted band and takes the players, once', async () => {
    const from = storeAt(1);
    await from.saveBand(band('b1', 'Porch', 5));
    await from.saveSong({ ...make('s2', 'more', 10), bandId: 'b1' });
    const zip = await backupOf(from);
    const to = storeAt(25);
    await to.saveBand(band('b1', 'Porch', 5));
    await to.deleteBand('b1');
    await restoreInto(to, zip);
    const song = await to.loadSong('s2');
    expect(song).not.toHaveProperty('bandId');
    expect(song).toMatchObject({ players: [{ instrument: 'banjo' }], updatedAt: 10 });
    expect((await restoreInto(to, zip)).changed).toBe(false);
  });

  it('R4: a copy newer than the delete comes back, and the newer of two copies wins', () => {
    const plan = planBandRestore([band('b1', 'v1', 30), band('b1', 'v2', 31)], [], [{ id: 'b1', updatedAt: 20 }]);
    expect(plan.save.map((b) => b.name)).toEqual(['v2']);
    expect(plan).toMatchObject({ added: 1, updated: 0, unchanged: 0 });
  });

  it('never reads a band file as a song or an album, and counts a newer one', () => {
    const newer = { ...band('z', 'Future', 1), schemaVersion: 99 };
    const read = readIncoming([file('b.json', JSON.stringify(band('b1', 'Porch', 1))), file('z.json', JSON.stringify(newer))]);
    expect(read).toMatchObject({ songs: [], newer: 1, unreadable: 0 });
    expect(read.albums).toBeUndefined();
    expect(read.bands).toEqual([band('b1', 'Porch', 1)]);
  });

  it('says what happened to bands', () => {
    const c = { added: 0, updated: 0, keptOlder: 0, unchanged: 0, unreadable: 0, newer: 0 };
    expect(restoreMessage({ ...c, bandsAdded: 2 })).toBe('Added 2 bands');
    expect(restoreMessage({ ...c, albumsAdded: 1, bandsUpdated: 1 })).toBe('Added 1 album. Updated 1 band');
    expect(restoreMessage({ ...c, bandsUnchanged: 1 })).toBe('Every band was already here');
  });
});

describe('ChordPro and text files (#263)', () => {
  const chart = '{title: Porch Light}\n{key: G}\n{capo: 2}\n{start_of_verse: Verse 1}\n[G]Leave the [C]light on\n{end_of_verse}\n';

  it('reads a chart file as a new song, with no id of its own', () => {
    const read = readIncoming([file('porch.cho', chart)], counter(), NOW);
    expect(read).toMatchObject({ unreadable: 0, newer: 0 });
    expect(read.songs).toHaveLength(1);
    expect(read.songs[0]).toMatchObject({ hadId: false, song: { title: 'Porch Light', key: 'G major', capo: 2, updatedAt: NOW } });
  });

  it('names a song with no title after its file', () => {
    expect(readIncoming([file('My_Old Song.txt', 'just words\nand more')], counter(), NOW).songs[0]!.song.title).toBe('My Old Song');
  });

  it('reads charts in a zip, but leaves notes in it alone', () => {
    const read = readIncoming([{ name: 'songs.zip', bytes: zipOf({ 'set/porch.pro': chart, 'README.txt': 'hello' }) }], counter(), NOW);
    expect(read.songs.map((s) => s.song.title)).toEqual(['Porch Light']);
    expect(read.unreadable).toBe(0);
  });

  it('counts an empty or binary file as unreadable', () => {
    expect(readIncoming([file('a.cho', '  \n'), file('b.txt', 'PK\u0000\u0001')], counter(), NOW)).toMatchObject({ songs: [], unreadable: 2 });
  });

  it('finds the same file again: nothing is added twice', () => {
    const first = readIncoming([file('porch.cho', chart)], counter('a'), NOW).songs[0]!.song;
    const again = readIncoming([file('porch.cho', chart)], counter('b'), NOW + 5000);
    const plan = planRestore(again, { ...none, songs: [first] }, NOW + 5000, counter('p'));
    expect(JSON.stringify(plan)).not.toContain('Porch Light');
    expect(JSON.stringify(planRestore(again, none, NOW, counter('p')))).toContain('Porch Light');
  });

  it('says what it left out of a file', () => {
    const read = readIncoming([file('a.cho', `${chart}{sot}\ne|--0--|\n{eot}\n`)], counter(), NOW);
    expect(restoreMessage(planRestore(read, none, NOW).counts)).toBe('Added 1 song. Left out: guitar tab');
  });
});
