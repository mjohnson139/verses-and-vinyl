/**
 * "Bring songs in": a backup zip or song .json files turned into what to add,
 * update or keep, then applied through a port. Pure: no file system, no host.
 * Hard line: an import never overwrites a newer copy and never loses words. A
 * song this device has newer, or different at the same time, is kept as a
 * version; a song it replaces is saved as a version first.
 */
import { checkpoint, isTombstone, makeVersion, newId, parseStoredSong, sameContent, snapshotOf } from '@verses-and-vinyl/domain';
import type { ID, IdFactory, Song, Version } from '@verses-and-vinyl/domain';
import { strFromU8, unzipSync } from 'fflate';
import type { ExportedSong } from '../store';
import { UNSAVED_CHANGES } from './backup';

export interface IncomingFile {
  name: string;
  bytes: Uint8Array;
}
export interface Incoming {
  song: Song;
  /** False when the file had no usable id (prototype songs): the song got a new one. */
  hadId: boolean;
}
export interface ReadResult {
  songs: Incoming[];
  unreadable: number;
  newer: number;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

const isZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const decode = (b: Uint8Array) => strFromU8(b).replace(/^﻿/, '');

/** Zip entries worth reading: song .json files, not folders, macOS litter or dot files. */
function isSongEntry(path: string): boolean {
  if (path.endsWith('/') || path.startsWith('__MACOSX/') || path.includes('/__MACOSX/')) return false;
  const base = path.split('/').pop() ?? '';
  return !base.startsWith('.') && base.toLowerCase().endsWith('.json');
}

function readOne(text: string, makeId: IdFactory, out: ReadResult): void {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    out.unreadable++;
    return;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || (raw as { deleted?: unknown }).deleted === true) {
    out.unreadable++;
    return;
  }
  const id = (raw as { id?: unknown }).id;
  const hadId = typeof id === 'string' && SAFE_ID.test(id);
  const parsed = parseStoredSong(text, hadId ? id : makeId(), makeId);
  if (parsed.ok && !isTombstone(parsed.value)) out.songs.push({ song: parsed.value, hadId });
  else if (!parsed.ok && parsed.kind === 'newer') out.newer++;
  else out.unreadable++;
}

/** Every song in the files: zips are opened, anything else is read as one song's JSON. */
export function readIncoming(files: IncomingFile[], makeId: IdFactory = newId): ReadResult {
  const out: ReadResult = { songs: [], unreadable: 0, newer: 0 };
  for (const file of files) {
    if (!isZip(file.bytes)) {
      readOne(decode(file.bytes), makeId, out);
      continue;
    }
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(file.bytes);
    } catch {
      out.unreadable++;
      continue;
    }
    for (const path of Object.keys(entries)) {
      if (!isSongEntry(path)) continue;
      let text: string;
      try {
        text = decode(entries[path]!);
      } catch {
        out.unreadable++;
        continue;
      }
      readOne(text, makeId, out);
    }
  }
  return out;
}

export interface DeviceView {
  /** Every readable song on the device. */
  songs: Song[];
  /** Versions (newest first) for device songs that incoming songs share an id with. */
  versions: Record<ID, Version[]>;
  /** Ids whose device file this app can't read (from a newer app): never touched. */
  locked: ID[];
}

export type RestoreOp =
  | { kind: 'add'; song: Song }
  /** Save `before` (when not null) as a version of song.id first, then save song. */
  | { kind: 'replace'; song: Song; before: Version | null }
  /** The incoming copy is not newer: kept as a version, the device song stays. */
  | { kind: 'keep-version'; songId: ID; version: Version };

export interface RestoreCounts {
  added: number;
  updated: number;
  keptOlder: number;
  unchanged: number;
  unreadable: number;
  newer: number;
}
export interface RestorePlan {
  ops: RestoreOp[];
  counts: RestoreCounts;
}

/** Decides, for each incoming song in order, whether to add, replace, keep as a version or leave alone. */
export function planRestore(read: ReadResult, device: DeviceView, now: number, makeId: IdFactory = newId): RestorePlan {
  const songs = new Map<ID, Song>(device.songs.map((s) => [s.id, s]));
  const versions: Record<ID, Version[]> = { ...device.versions };
  const locked = new Set(device.locked);
  const ops: RestoreOp[] = [];
  const counts: RestoreCounts = { added: 0, updated: 0, keptOlder: 0, unchanged: 0, unreadable: read.unreadable, newer: read.newer };

  const add = (song: Song) => {
    ops.push({ kind: 'add', song });
    songs.set(song.id, song);
    counts.added++;
  };

  for (const { song, hadId } of read.songs) {
    if (locked.has(song.id)) {
      counts.unchanged++;
      continue;
    }
    const incoming = snapshotOf(song);
    if (!hadId) {
      if ([...songs.values()].some((s) => sameContent(snapshotOf(s), incoming))) counts.unchanged++;
      else add(song);
      continue;
    }
    const mine = songs.get(song.id);
    if (!mine) {
      add(song);
      continue;
    }
    if (sameContent(snapshotOf(mine), incoming)) {
      counts.unchanged++;
      continue;
    }
    const list = versions[song.id] ?? [];
    if (song.updatedAt > mine.updatedAt) {
      const before = checkpoint(list, mine, now, makeId);
      ops.push({ kind: 'replace', song, before });
      songs.set(song.id, song);
      versions[song.id] = before ? [before, ...list] : list;
      counts.updated++;
    } else if (list.some((v) => sameContent(v.snapshot, incoming))) {
      counts.unchanged++;
    } else {
      const version = makeVersion(song, 'From a backup', 'device', song.updatedAt > 0 ? song.updatedAt : now, makeId);
      ops.push({ kind: 'keep-version', songId: song.id, version });
      versions[song.id] = [version, ...list];
      counts.keptOlder++;
    }
  }
  return { ops, counts };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the library says afterwards. */
export function restoreMessage(c: RestoreCounts): string {
  const group: string[] = [];
  if (c.added) group.push(`Added ${plural(c.added, 'song', 'songs')}`);
  if (c.updated) group.push(`updated ${c.updated}`);
  if (c.keptOlder) group.push(`kept ${plural(c.keptOlder, 'older copy as a version', 'older copies as versions')}`);
  const sentences: string[] = [];
  if (group.length) sentences.push(group.join(', ').replace(/^./, (ch) => ch.toUpperCase()));
  else if (c.unchanged > 0) sentences.push('Every song was already here');
  else if (!c.unreadable && !c.newer) sentences.push('No songs in that file');
  if (c.unreadable) sentences.push(`Couldn't read ${plural(c.unreadable, 'file', 'files')}`);
  if (c.newer) sentences.push(`${plural(c.newer, 'song needs', 'songs need')} a newer version of the app`);
  return sentences.join('. ');
}

export interface RestoreDeps {
  /** Saves anything still pending; false means something is unsaved, so stop. */
  saveAll: () => Promise<boolean>;
  /** Every device song as file text (newer-app files included raw). */
  exportSongs: () => Promise<ExportedSong[]>;
  listVersions: (songId: ID) => Promise<Version[]>;
  saveSong: (song: Song) => Promise<void>;
  saveVersion: (songId: ID, version: Version) => Promise<void>;
  now: () => number;
  makeId?: IdFactory;
}
export interface RestoreOutcome {
  message: string;
  changed: boolean;
}

export const RESTORE_FAILED = "Couldn't bring those songs in. Try again";

async function deviceView(read: ReadResult, deps: RestoreDeps): Promise<DeviceView> {
  const songs: Song[] = [];
  const locked: ID[] = [];
  for (const exported of await deps.exportSongs()) {
    const parsed = parseStoredSong(exported.text, exported.id, deps.makeId);
    if (parsed.ok && !isTombstone(parsed.value)) songs.push(parsed.value);
    else if (!parsed.ok && parsed.kind === 'newer') locked.push(exported.id);
  }
  const versions: Record<ID, Version[]> = {};
  const onDevice = new Set(songs.map((s) => s.id));
  for (const { song } of read.songs) {
    if (onDevice.has(song.id) && !versions[song.id]) versions[song.id] = await deps.listVersions(song.id);
  }
  return { songs, versions, locked };
}

/** Brings the files' songs in. Never throws: a failure is a line of copy. */
export async function restoreSongs(files: IncomingFile[], deps: RestoreDeps): Promise<RestoreOutcome> {
  let applied = false;
  try {
    if (!(await deps.saveAll())) return { message: UNSAVED_CHANGES, changed: false };
    const read = readIncoming(files, deps.makeId);
    const device = await deviceView(read, deps);
    const { ops, counts } = planRestore(read, device, deps.now(), deps.makeId);
    for (const op of ops) {
      if (op.kind === 'keep-version') await deps.saveVersion(op.songId, op.version);
      else {
        if (op.kind === 'replace' && op.before) {
          await deps.saveVersion(op.song.id, op.before);
          applied = true;
        }
        await deps.saveSong(op.song);
      }
      applied = true;
    }
    return { message: restoreMessage(counts), changed: ops.length > 0 };
  } catch {
    return { message: RESTORE_FAILED, changed: applied };
  }
}
