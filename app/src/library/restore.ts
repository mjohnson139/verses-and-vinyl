/**
 * "Bring songs in": a backup zip or song .json files turned into what to add,
 * update or keep, then applied through a port. Pure: no file system, no host.
 * Hard line: an import never overwrites a newer copy and never loses words. A
 * song this device has newer, or different at the same time, is kept as a
 * version; a song it replaces is saved as a version first.
 */
import { checkpoint, isAlbumFile, isBandFile, isNewerAlbum, isNewerBand, isTombstone, makeVersion, newId, parseStoredSong, readSongText, readAlbum, readBand, sameContent, snapshotOf } from '@verses-and-vinyl/domain';
import type { Album, Band, ID, IdFactory, Player, Song, Version } from '@verses-and-vinyl/domain';
import { strFromU8, unzipSync } from 'fflate';
import type { ExportedSong } from '../store';
import { UNSAVED_CHANGES } from './backup';
import { withoutDeletedBand } from './deletedBands';
import { isSongTextFile, skippedText, titleFromFile } from './importText';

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
  /** Album files found next to the songs. Always set by `readIncoming`. */
  albums?: Album[];
  /** Band files found next to the songs. */
  bands?: Band[];
  unreadable: number;
  newer: number;
  /** What the reader of ChordPro and text files left out, such as 'tab'. */
  skipped?: string[];
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

const isZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const decode = (b: Uint8Array) => strFromU8(b).replace(/^﻿/, '');

/** Zip entries worth reading: song .json files and ChordPro files, not folders, macOS litter or dot files. */
function isSongEntry(path: string): boolean {
  if (path.endsWith('/') || path.startsWith('__MACOSX/') || path.includes('/__MACOSX/')) return false;
  const base = path.split('/').pop() ?? '';
  return !base.startsWith('.') && (base.toLowerCase().endsWith('.json') || isSongTextFile(base, true));
}

/** A ChordPro or text file as a new song. Ids inside come from the place in the file, so the same file twice is the same song. */
function readText(name: string, text: string, makeId: IdFactory, now: number, out: ReadResult): void {
  if (!text.trim() || text.includes('\u0000')) {
    out.unreadable++;
    return;
  }
  // A song file of this app that got a .txt ending (mail apps do this) is still a song file.
  if (/^\uFEFF?\s*\{\s*"/.test(text)) return readOne(text, makeId, out);
  let n = 0;
  const { song, skipped } = readSongText({ text }, now, () => `t${++n}`);
  if (skipped.length) out.skipped = [...new Set([...(out.skipped ?? []), ...skipped])];
  out.songs.push({ song: { ...song, id: makeId(), title: song.title || titleFromFile(name) }, hadId: false });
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
  if (isAlbumFile(raw)) {
    const album = readAlbum(raw);
    if (album) (out.albums ??= []).push(album);
    else if (isNewerAlbum(raw)) out.newer++;
    else out.unreadable++;
    return;
  }
  if (isBandFile(raw)) {
    const band = readBand(raw);
    if (band) (out.bands ??= []).push(band);
    else if (isNewerBand(raw)) out.newer++;
    else out.unreadable++;
    return;
  }
  const id = (raw as { id?: unknown }).id;
  const hadId = typeof id === 'string' && SAFE_ID.test(id);
  const parsed = parseStoredSong(text, hadId ? id : makeId(), makeId);
  if (parsed.ok && !isTombstone(parsed.value)) out.songs.push({ song: parsed.value, hadId });
  else if (!parsed.ok && parsed.kind === 'newer') out.newer++;
  else out.unreadable++;
}

/** Every song in the files: zips are opened, a ChordPro or text file becomes a new song, anything else is read as one song's JSON. */
export function readIncoming(files: IncomingFile[], makeId: IdFactory = newId, now = 0): ReadResult {
  const out: ReadResult = { songs: [], unreadable: 0, newer: 0 };
  for (const file of files) {
    if (!isZip(file.bytes)) {
      if (isSongTextFile(file.name)) readText(file.name, decode(file.bytes), makeId, now, out);
      else readOne(decode(file.bytes), makeId, out);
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
      if (isSongTextFile(path, true)) readText(path, text, makeId, now, out);
      else readOne(text, makeId, out);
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
  /** Albums added and updated. Missing means 0. */
  albumsAdded?: number;
  albumsUpdated?: number;
  /** Albums in the file that the device already had as they are. Missing means 0. */
  albumsUnchanged?: number;
  /** As the album counts, for bands. A band this device deleted counts as unchanged. */
  bandsAdded?: number;
  bandsUpdated?: number;
  bandsUnchanged?: number;
  skipped?: string[];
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
  const counts: RestoreCounts = { added: 0, updated: 0, keptOlder: 0, unchanged: 0, unreadable: read.unreadable, newer: read.newer, ...(read.skipped ? { skipped: read.skipped } : {}) };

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

interface MergePlan<T> {
  save: T[];
  added: number;
  updated: number;
  unchanged: number;
}
export type AlbumRestorePlan = MergePlan<Album>;
export type BandRestorePlan = MergePlan<Band>;

/** Merges by id: no device item with that id adds, an older one is replaced, else unchanged. Of two incoming copies, the newer wins. */
function mergeById<T extends { id: ID; updatedAt: number }>(incoming: T[], device: T[], isDeleted: (item: T) => boolean): MergePlan<T> {
  const best = new Map<ID, T>();
  for (const item of incoming) {
    const seen = best.get(item.id);
    if (!seen || item.updatedAt > seen.updatedAt) best.set(item.id, item);
  }
  const mine = new Map(device.map((item) => [item.id, item] as const));
  const plan: MergePlan<T> = { save: [], added: 0, updated: 0, unchanged: 0 };
  for (const item of best.values()) {
    const have = mine.get(item.id);
    if (isDeleted(item) || (have && have.updatedAt >= item.updatedAt)) {
      plan.unchanged++;
      continue;
    }
    if (have) plan.updated++;
    else plan.added++;
    plan.save.push(item);
  }
  return plan;
}

export function planAlbumRestore(incoming: Album[], device: Album[]): AlbumRestorePlan {
  return mergeById(incoming, device, () => false);
}

/** As albums, but a band deleted on this device at or after the incoming copy's time stays deleted. */
export function planBandRestore(incoming: Band[], device: Band[], deleted: { id: ID; updatedAt: number }[]): BandRestorePlan {
  const deletedAt = new Map(deleted.map((d) => [d.id, d.updatedAt] as const));
  return mergeById(incoming, device, (band) => (deletedAt.get(band.id) ?? -Infinity) >= band.updatedAt);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Added 2 albums, updated 1 album", or '' when nothing was added or updated. */
function changedSentence(added: number, updated: number, one: string, many: string): string {
  const group: string[] = [];
  if (added) group.push(`Added ${plural(added, one, many)}`);
  if (updated) group.push(`updated ${plural(updated, one, many)}`);
  return group.join(', ').replace(/^./, (ch) => ch.toUpperCase());
}

/** What the library says afterwards. */
export function restoreMessage(c: RestoreCounts): string {
  const extras = [
    changedSentence(c.albumsAdded ?? 0, c.albumsUpdated ?? 0, 'album', 'albums'),
    changedSentence(c.bandsAdded ?? 0, c.bandsUpdated ?? 0, 'band', 'bands'),
  ].filter(Boolean);
  const group: string[] = [];
  if (c.added) group.push(`Added ${plural(c.added, 'song', 'songs')}`);
  if (c.updated) group.push(`updated ${c.updated}`);
  if (c.keptOlder) group.push(`kept ${plural(c.keptOlder, 'older copy as a version', 'older copies as versions')}`);
  const sentences: string[] = [];
  if (group.length) sentences.push(group.join(', ').replace(/^./, (ch) => ch.toUpperCase()));
  else if (c.unchanged > 0) sentences.push('Every song was already here');
  else if (!extras.length && c.albumsUnchanged) sentences.push('Every album was already here');
  else if (!extras.length && c.bandsUnchanged) sentences.push('Every band was already here');
  else if (!extras.length && !c.unreadable && !c.newer) sentences.push('No songs in that file');
  sentences.push(...extras);
  if (c.unreadable) sentences.push(`Couldn't read ${plural(c.unreadable, 'file', 'files')}`);
  if (c.skipped?.length) sentences.push(`Left out: ${skippedText(c.skipped)}`);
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
  /** With `saveAlbum`: the albums on the device, and a way to save one. Without both, albums in the file are skipped. */
  listAlbums?: () => Promise<Album[]>;
  saveAlbum?: (album: Album) => Promise<void>;
  /** As the album pair, for bands. `listDeletedBands` keeps a deleted band deleted. */
  listBands?: () => Promise<Band[]>;
  saveBand?: (band: Band) => Promise<void>;
  listDeletedBands?: () => Promise<{ id: ID; updatedAt: number }[]>;
  /** The players a deleted band had, when the app still knows them. */
  deletedPlayers?: (id: ID) => readonly Player[] | undefined;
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

/** The incoming songs with no link to a band that stays deleted. The file's copy of that band gives its players. */
async function withoutDeletedBands(read: ReadResult, deps: RestoreDeps): Promise<ReadResult> {
  if (!deps.listBands || !deps.listDeletedBands) return read;
  const device = await deps.listBands();
  const deleted = await deps.listDeletedBands();
  const incoming = read.bands ?? [];
  // A band the file revives (newer than its delete) is live.
  const live = [...device, ...planBandRestore(incoming, device, deleted).save];
  const known = new Map(deleted.map((d) => [d.id, incoming.find((b) => b.id === d.id)?.players ?? deps.deletedPlayers?.(d.id) ?? []]));
  return { ...read, songs: read.songs.map((s) => ({ ...s, song: withoutDeletedBand(s.song, live, known) })) };
}

/** Brings the files' songs in. Never throws: a failure is a line of copy. */
export async function restoreSongs(files: IncomingFile[], deps: RestoreDeps): Promise<RestoreOutcome> {
  let applied = false;
  try {
    if (!(await deps.saveAll())) return { message: UNSAVED_CHANGES, changed: false };
    const read = await withoutDeletedBands(readIncoming(files, deps.makeId, deps.now()), deps);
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
    let albumsChanged = false;
    if (deps.listAlbums && deps.saveAlbum && read.albums?.length) {
      const albums = planAlbumRestore(read.albums, await deps.listAlbums());
      for (const album of albums.save) {
        await deps.saveAlbum(album);
        applied = albumsChanged = true;
      }
      Object.assign(counts, { albumsAdded: albums.added, albumsUpdated: albums.updated, albumsUnchanged: albums.unchanged });
    }
    let bandsChanged = false;
    if (deps.listBands && deps.saveBand && read.bands?.length) {
      const deleted = deps.listDeletedBands ? await deps.listDeletedBands() : [];
      const bands = planBandRestore(read.bands, await deps.listBands(), deleted);
      for (const band of bands.save) {
        await deps.saveBand(band);
        applied = bandsChanged = true;
      }
      Object.assign(counts, { bandsAdded: bands.added, bandsUpdated: bands.updated, bandsUnchanged: bands.unchanged });
    }
    return { message: restoreMessage(counts), changed: ops.length > 0 || albumsChanged || bandsChanged };
  } catch {
    return { message: RESTORE_FAILED, changed: applied };
  }
}
