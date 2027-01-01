/**
 * The local store's rules, over the small `Fs` port. Pure: no React, no Expo.
 *
 * Songs and versions are JSON files, one per song and per version. Every
 * write goes through `writeSafe` on a single queue, and launch recovery
 * (run once, before the first read) finishes or discards half-done writes,
 * so a kill at any step never corrupts or loses a song. A file that will not
 * parse is moved to `quarantine/`, never deleted. The design is in
 * docs/solutions/spikes/local-store-json-files-vs-sqlite.md.
 */
import {
  addVersion,
  isAlbumTombstone,
  isBandTombstone,
  isNewerAlbum,
  isNewerBand,
  isSafeAlbumId,
  isSafeBandId,
  isTombstone,
  makeAlbumTombstone,
  makeBandTombstone,
  makeTombstone,
  parseStoredSong,
  parseVersion,
  readAlbum,
  readBand,
  songFromVersion,
  songSummary,
  sortAlbums,
  sortBands,
} from '@verses-and-vinyl/domain';
import type { Album, Band, ID, Song, Version } from '@verses-and-vinyl/domain';
import type { Fs } from './fs';

export interface SongEntry {
  id: ID;
  title: string;
  updatedAt: number;
  /**
   * What the row in My Songs says under the title (`songSummary`). Optional: an index written by an older
   * app has none, and the rescan after launch fills them in. Only a cache, like the rest of the index.
   */
  firstLine?: string;
  parts?: number;
  chords?: number;
  /** The saved band the song uses (`Song.bandId`), for "Used in N songs". Missing in an older index until the rescan. */
  bandId?: ID;
  /** When the song was made. Missing on an older song (from before this feature). */
  createdAt?: number;
}
/** One album file as a backup carries it: the text the store would write, and what to name it by. */
export interface ExportedAlbum {
  id: ID;
  name: string;
  updatedAt: number;
  /** JSON, the same format as albums/<id>.json. */
  text: string;
}
/** One band file as a backup carries it: the text the store would write, and what to name it by. */
export interface ExportedBand {
  id: ID;
  name: string;
  updatedAt: number;
  /** JSON, the same format as bands/<id>.json. */
  text: string;
}
/** One song file as a backup carries it: the text the store would write, and what to name it by. */
export interface ExportedSong {
  id: ID;
  title: string;
  updatedAt: number;
  /** JSON, the same format as songs/<id>.json. */
  text: string;
}
export interface StoreOptions {
  now?: () => number;
}
export interface Store {
  /** The library list, newest updatedAt first. Reads index.json; rebuilds it by scanning songs/ if missing or unparsable. */
  listSongs(): Promise<SongEntry[]>;
  /** Scans songs/, rewrites index.json if it differs, returns the fresh list. The app calls this in the background after launch. */
  rescan(): Promise<SongEntry[]>;
  /** The song, or null if missing, deleted (tombstone) or from a newer app. */
  loadSong(id: ID): Promise<Song | null>;
  /** Writes songs/<id>.json, then the index. Overwrites a tombstone (undo of a delete). */
  saveSong(song: Song): Promise<void>;
  /** Replaces the song with a tombstone and drops it from the index. Versions stay. */
  deleteSong(id: ID): Promise<void>;
  /**
   * Every song on the device as file text, newest updatedAt first, for a
   * manual backup. Deleted songs are left out. A damaged file is healed the
   * same way `loadSong` heals it; a song from a newer app is copied as it is,
   * since a backup must not drop words this app cannot read.
   */
  exportSongs(): Promise<ExportedSong[]>;
  /** Every readable, live album, sorted by name. Albums from a newer app and deleted albums are left out. */
  listAlbums(): Promise<Album[]>;
  /** Writes albums/<id>.json. Overwrites a tombstone. Does nothing when the file there is from a newer app. */
  saveAlbum(album: Album): Promise<void>;
  /** Replaces the album with a tombstone. Songs are never touched. Does nothing for a file from a newer app. */
  deleteAlbum(id: ID): Promise<void>;
  /** Every live album as file text for a backup, sorted by name; a file from a newer app is copied raw. */
  exportAlbums(): Promise<ExportedAlbum[]>;
  /** Every readable, live band, sorted by name. Bands from a newer app and deleted bands are left out. */
  listBands(): Promise<Band[]>;
  /** Writes bands/<id>.json. Overwrites a tombstone. Does nothing when the file there is from a newer app. */
  saveBand(band: Band): Promise<void>;
  /** Replaces the band with a tombstone. Songs are never touched. Does nothing for a file from a newer app. */
  deleteBand(id: ID): Promise<void>;
  /** Every live band as file text for a backup, sorted by name; a file from a newer app is copied raw. */
  exportBands(): Promise<ExportedBand[]>;
  /** The deleted bands, so a restore does not bring one back. */
  listDeletedBands(): Promise<{ id: ID; updatedAt: number }[]>;
  /** The song's versions, newest `at` first. */
  listVersions(songId: ID): Promise<Version[]>;
  /** Writes the version, then deletes the files of the versions that fall off (domain `addVersion`, latest 60). */
  saveVersion(songId: ID, version: Version): Promise<void>;
}

const dirname = (path: string) => path.slice(0, path.lastIndexOf('/'));
const stripSuffix = (name: string, suffix: string) => name.slice(0, -suffix.length);

/** A whole file the app wrote: every file the store writes is a JSON object or array. */
function isCompleteJson(text: string | null): text is string {
  if (text === null) return false;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null;
  } catch {
    return false;
  }
}

/** What reading a song file found. `healed`: the file was bad, so it was set aside and maybe replaced. */
interface Loaded {
  song: Song | null;
  healed: boolean;
}

function isEntryList(x: unknown): x is SongEntry[] {
  return (
    Array.isArray(x) &&
    x.every(
      (e: unknown) =>
        typeof e === 'object' &&
        e !== null &&
        typeof (e as SongEntry).id === 'string' &&
        typeof (e as SongEntry).title === 'string' &&
        typeof (e as SongEntry).updatedAt === 'number' &&
        // The row summary is optional (an older app wrote none), but never of the wrong type.
        ['undefined', 'string'].includes(typeof (e as SongEntry).firstLine) &&
        ['undefined', 'number'].includes(typeof (e as SongEntry).parts) &&
        ['undefined', 'number'].includes(typeof (e as SongEntry).chords) &&
        ['undefined', 'string'].includes(typeof (e as SongEntry).bandId) &&
        ((e as SongEntry).createdAt === undefined || Number.isFinite((e as SongEntry).createdAt)),
    )
  );
}

const newestFirst = (a: SongEntry, b: SongEntry) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1);
/** The song's row in the library index, with its summary, and createdAt when it is known. */
export const songEntry = (song: Song, createdAt?: number): SongEntry => ({
  id: song.id,
  title: song.title,
  updatedAt: song.updatedAt,
  ...songSummary(song),
  ...(song.bandId ? { bandId: song.bandId } : {}),
  ...(createdAt === undefined ? {} : { createdAt }),
});

export function createStore(fs: Fs, root: string, options: StoreOptions = {}): Store {
  const now = options.now ?? Date.now;
  const base = root.endsWith('/') ? root.slice(0, -1) : root;
  const songsDir = `${base}/songs`;
  const indexPath = `${base}/index.json`;
  const quarantineDir = `${base}/quarantine`;
  const songPath = (id: ID) => `${songsDir}/${id}.json`;
  const versionsDir = (songId: ID) => `${base}/versions/${songId}`;
  const versionPath = (songId: ID, id: ID) => `${versionsDir(songId)}/${id}.json`;

  // ---- writing ----

  /**
   * The old copy is never removed before the new one is in place. It becomes
   * `.bak`, the previous good copy until the next save replaces it.
   */
  function writeSafe(path: string, text: string, old: 'keep' | 'quarantine' = 'keep'): void {
    fs.mkdirp(dirname(path));
    fs.writeText(`${path}.tmp`, text);
    retire(path, old);
    fs.move(`${path}.tmp`, path);
  }

  /**
   * Moves the file at `path` out of the way of a complete new copy. A good
   * file becomes `.bak`; a damaged one (or one being healed) is quarantined,
   * so it never replaces a good `.bak`.
   */
  function retire(path: string, old: 'keep' | 'quarantine'): void {
    const text = fs.readText(path);
    if (text === null) return;
    if (old === 'keep' && isCompleteJson(text)) fs.move(path, `${path}.bak`);
    else quarantine(path);
  }

  /** Sets a bad file aside under its path's name. Never deleted: it may be all that is left of someone's words. */
  function quarantine(path: string): void {
    const name = path.slice(base.length + 1).split('/').join('__');
    fs.mkdirp(quarantineDir);
    let dest = `${quarantineDir}/${name}.${now()}`;
    for (let n = 1; fs.readText(dest) !== null; n++) dest = `${quarantineDir}/${name}.${now()}-${n}`;
    fs.move(path, dest);
  }

  // ---- launch recovery ----

  function walk(dir: string, tmps: string[], baks: string[]): void {
    for (const name of fs.list(dir)) {
      const path = `${dir}/${name}`;
      if (name.endsWith('.tmp')) tmps.push(path);
      else if (name.endsWith('.bak')) baks.push(path);
      else if (!name.includes('.')) walk(path, tmps, baks); // a folder
    }
  }

  /**
   * Finishes or discards half-done writes. The test is "is it complete
   * JSON", not "is it a valid song", so index, version and later files
   * recover the same way and a song from a newer app is kept; validation
   * happens when a file is read.
   */
  function recover(): void {
    const tmps: string[] = [];
    const baks: string[] = [];
    walk(base, tmps, baks);
    for (const tmp of tmps) {
      const target = stripSuffix(tmp, '.tmp');
      if (isCompleteJson(fs.readText(tmp))) {
        retire(target, 'keep');
        fs.move(tmp, target);
      } else {
        fs.remove(tmp);
      }
    }
    // A backup with no file beside it: the file was lost mid-write. Put it back.
    for (const bak of baks) {
      const target = stripSuffix(bak, '.bak');
      if (fs.readText(target) === null && fs.readText(bak) !== null) fs.move(bak, target);
    }
  }

  // ---- versions ----

  function readVersions(songId: ID): Version[] {
    const dir = versionsDir(songId);
    const versions: Version[] = [];
    for (const name of fs.list(dir)) {
      if (!name.endsWith('.json')) continue; // .bak and .tmp are not versions
      const id = stripSuffix(name, '.json');
      const text = fs.readText(`${dir}/${name}`);
      if (text === null) continue;
      const parsed = parseVersion(text, id);
      if (parsed.ok) versions.push(parsed.value);
      else if (parsed.kind !== 'newer') quarantine(`${dir}/${name}`);
    }
    return versions.sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
  }

  // ---- reading songs ----

  /**
   * The song file is unreadable: replace it from the backup, then the newest
   * version. The replacement is written before the bad file is set aside, so
   * a kill in between never leaves the song with no file and no `.bak`.
   */
  function heal(id: ID): Song | null {
    const path = songPath(id);
    const bakText = fs.readText(`${path}.bak`);
    const bak = bakText === null ? null : parseStoredSong(bakText, id);
    if (bak?.ok && !isTombstone(bak.value)) {
      writeSafe(path, JSON.stringify(bak.value), 'quarantine');
      return bak.value;
    }
    // A tombstone backup means the bad file was a delete being undone: words beat the delete.
    const newest = readVersions(id)[0];
    if (newest) {
      const rebuilt = songFromVersion(id, newest);
      writeSafe(path, JSON.stringify(rebuilt), 'quarantine');
      return rebuilt;
    }
    if (bak?.ok) writeSafe(path, JSON.stringify(bak.value), 'quarantine');
    else quarantine(path);
    return null;
  }

  function readSong(id: ID): Loaded {
    const text = fs.readText(songPath(id));
    if (text === null) return { song: null, healed: false };
    const parsed = parseStoredSong(text, id);
    // A repaired song is not rewritten now; it is written on the next save.
    if (parsed.ok) return { song: isTombstone(parsed.value) ? null : parsed.value, healed: false };
    if (parsed.kind === 'newer') return { song: null, healed: false }; // from a newer app: leave it alone
    return { song: heal(id), healed: true };
  }

  // ---- export ----

  /** The title of a file this app cannot read (from a newer app), or '' if it has none. */
  function rawTitle(text: string): { title: string; updatedAt: number } {
    try {
      const raw: unknown = JSON.parse(text);
      const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
      return { title: typeof o.title === 'string' ? o.title : '', updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : 0 };
    } catch {
      return { title: '', updatedAt: 0 };
    }
  }

  function exportAll(): ExportedSong[] {
    const out: ExportedSong[] = [];
    let anyHealed = false;
    for (const name of fs.list(songsDir)) {
      if (!name.endsWith('.json')) continue;
      const id = stripSuffix(name, '.json');
      const { song, healed } = readSong(id);
      anyHealed ||= healed;
      if (song) {
        out.push({ id: song.id, title: song.title, updatedAt: song.updatedAt, text: JSON.stringify(song) });
        continue;
      }
      const text = fs.readText(songPath(id));
      if (text === null) continue;
      const parsed = parseStoredSong(text, id);
      if (!parsed.ok && parsed.kind === 'newer') out.push({ id, ...rawTitle(text), text });
    }
    if (anyHealed) rebuildIndex();
    return out.sort(newestFirst);
  }

  // ---- albums and bands: one JSON file each, with a tombstone for a delete ----

  interface NamedKind<T> {
    dir: string;
    label: string;
    read: (raw: unknown) => T | null;
    isTombstone: (raw: unknown) => boolean;
    isNewer: (raw: unknown) => boolean;
    isSafeId: (id: unknown) => boolean;
    makeTombstone: (id: ID, at: number) => object;
    sort: <E extends { id: ID; name: string }>(list: readonly E[]) => E[];
  }

  type NamedRead<T> = { kind: 'live'; item: T } | { kind: 'deleted'; updatedAt: number } | { kind: 'newer'; text: string } | { kind: 'none' };

  function rawNamedInfo(text: string): { name: string; updatedAt: number } {
    try {
      const o = JSON.parse(text) as Record<string, unknown>;
      return { name: typeof o.name === 'string' ? o.name : '', updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : 0 };
    } catch {
      return { name: '', updatedAt: 0 };
    }
  }

  function namedFiles<T extends { id: ID; name: string; updatedAt: number }>(kind: NamedKind<T>) {
    const pathOf = (id: ID) => `${kind.dir}/${id}.json`;
    const ids = () => fs.list(kind.dir).filter((n) => n.endsWith('.json')).map((n) => stripSuffix(n, '.json'));

    /** A damaged file is replaced from its backup, else set aside. Never throws. */
    function healFile(id: ID): T | null {
      const path = pathOf(id);
      const bakText = fs.readText(`${path}.bak`);
      let item: T | null = null;
      try {
        item = bakText === null ? null : kind.read(JSON.parse(bakText));
      } catch {
        item = null;
      }
      if (item) writeSafe(path, JSON.stringify(item), 'quarantine');
      else quarantine(path);
      return item;
    }

    function readFile(id: ID): NamedRead<T> {
      const text = fs.readText(pathOf(id));
      if (text === null) return { kind: 'none' };
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        raw = undefined;
      }
      if (kind.isTombstone(raw)) return { kind: 'deleted', updatedAt: rawNamedInfo(text).updatedAt };
      if (kind.isNewer(raw)) return { kind: 'newer', text };
      const read = kind.read(raw);
      // The file name is the id: a file whose inner id differs is used under its file name, so a save never makes a second file.
      const item = read ? (read.id === id ? read : { ...read, id }) : healFile(id);
      return item ? { kind: 'live', item } : { kind: 'none' };
    }

    const isLocked = (id: ID) => readFile(id).kind === 'newer';

    return {
      list(): T[] {
        const out: T[] = [];
        for (const id of ids()) {
          const r = readFile(id);
          if (r.kind === 'live') out.push(r.item);
        }
        return kind.sort(out);
      },
      save(item: T): void {
        if (!kind.isSafeId(item.id)) throw new Error(`${kind.label} id is not safe as a file name`);
        if (!isLocked(item.id)) writeSafe(pathOf(item.id), JSON.stringify(item));
      },
      remove(id: ID): void {
        if (!kind.isSafeId(id)) return;
        if (!isLocked(id)) writeSafe(pathOf(id), JSON.stringify(kind.makeTombstone(id, now())));
      },
      exportFiles(): { id: ID; name: string; updatedAt: number; text: string }[] {
        const out = [];
        for (const id of ids()) {
          const r = readFile(id);
          if (r.kind === 'live') out.push({ id, name: r.item.name, updatedAt: r.item.updatedAt, text: JSON.stringify(r.item) });
          else if (r.kind === 'newer') out.push({ id, ...rawNamedInfo(r.text), text: r.text });
        }
        return kind.sort(out);
      },
      listDeleted(): { id: ID; updatedAt: number }[] {
        return ids().flatMap((id) => {
          const r = readFile(id);
          return r.kind === 'deleted' ? [{ id, updatedAt: r.updatedAt }] : [];
        });
      },
    };
  }

  const albums = namedFiles<Album>({
    dir: `${base}/albums`,
    label: 'album',
    read: readAlbum,
    isTombstone: isAlbumTombstone,
    isNewer: isNewerAlbum,
    isSafeId: isSafeAlbumId,
    makeTombstone: makeAlbumTombstone,
    sort: sortAlbums,
  });
  const bands = namedFiles<Band>({
    dir: `${base}/bands`,
    label: 'band',
    read: readBand,
    isTombstone: isBandTombstone,
    isNewer: isNewerBand,
    isSafeId: isSafeBandId,
    makeTombstone: makeBandTombstone,
    sort: sortBands,
  });

  // ---- the index: a cache, never the source of truth ----

  function readIndex(): SongEntry[] | null {
    const text = fs.readText(indexPath);
    if (text === null) return null;
    try {
      const parsed: unknown = JSON.parse(text);
      return isEntryList(parsed) ? parsed.slice().sort(newestFirst) : null;
    } catch {
      return null;
    }
  }

  /** Scans songs/. `known` is the current index: its createdAt is kept, since the song files do not hold it. */
  function scanSongs(known: SongEntry[] | null = null): SongEntry[] {
    const made = new Map(known?.flatMap((e) => (e.createdAt === undefined ? [] : [[e.id, e.createdAt] as const])));
    const entries: SongEntry[] = [];
    for (const name of fs.list(songsDir)) {
      if (!name.endsWith('.json')) continue;
      const { song } = readSong(stripSuffix(name, '.json'));
      if (song) entries.push(songEntry(song, made.get(song.id)));
    }
    return entries.sort(newestFirst);
  }

  const writeIndex = (entries: SongEntry[]) => writeSafe(indexPath, JSON.stringify(entries));

  function updateIndex(change: (entries: SongEntry[]) => SongEntry[]): void {
    writeIndex(change(readIndex() ?? scanSongs()).sort(newestFirst));
  }

  function rebuildIndex(): SongEntry[] {
    const fresh = scanSongs(readIndex());
    writeIndex(fresh);
    return fresh;
  }

  // ---- the queue ----

  let queue: Promise<unknown> = Promise.resolve();
  let recovered = false;

  /** One promise chain: a failed op rejects its own caller and never blocks the next. */
  function run<T>(op: () => T): Promise<T> {
    const result = queue.then(() => {
      if (!recovered) {
        recover();
        recovered = true;
      }
      return op();
    });
    queue = result.catch(() => undefined);
    return result;
  }

  return {
    listSongs: () => run(() => readIndex() ?? rebuildIndex()),
    rescan: () =>
      run(() => {
        const current = readIndex();
        const fresh = scanSongs(current);
        if (!current || JSON.stringify(current) !== JSON.stringify(fresh)) writeIndex(fresh);
        return fresh;
      }),
    loadSong: (id) =>
      run(() => {
        const { song, healed } = readSong(id);
        if (healed) rebuildIndex();
        return song;
      }),
    saveSong: (song) =>
      run(() => {
        // Read the index before the write: a rebuilt one would not know a new song from an older one.
        const known = readIndex() ?? scanSongs();
        const before = known.find((e) => e.id === song.id);
        // A song with no row and no file is new. One with a file but no row (undo of a delete, a lost row) is not: leave createdAt out.
        const isNew = !before && fs.readText(songPath(song.id)) === null;
        writeSafe(songPath(song.id), JSON.stringify(song));
        const createdAt = before ? before.createdAt : isNew ? song.updatedAt : undefined;
        writeIndex([...known.filter((e) => e.id !== song.id), songEntry(song, createdAt)].sort(newestFirst));
      }),
    deleteSong: (id) =>
      run(() => {
        writeSafe(songPath(id), JSON.stringify(makeTombstone(id, now())));
        updateIndex((entries) => entries.filter((e) => e.id !== id));
      }),
    exportSongs: () => run(exportAll),
    listAlbums: () => run(albums.list),
    saveAlbum: (album) => run(() => albums.save(album)),
    deleteAlbum: (id) => run(() => albums.remove(id)),
    exportAlbums: () => run(albums.exportFiles),
    listBands: () => run(bands.list),
    saveBand: (band) => run(() => bands.save(band)),
    deleteBand: (id) => run(() => bands.remove(id)),
    exportBands: () => run(bands.exportFiles),
    listDeletedBands: () => run(bands.listDeleted),
    listVersions: (songId) => run(() => readVersions(songId)),
    saveVersion: (songId, version) =>
      run(() => {
        const existing = readVersions(songId).filter((v) => v.id !== version.id);
        writeSafe(versionPath(songId, version.id), JSON.stringify(version));
        for (const gone of addVersion(existing, version).dropped) {
          // Backup first: a .bak with no file beside it would be "restored" by recovery.
          fs.remove(`${versionPath(songId, gone.id)}.bak`);
          fs.remove(versionPath(songId, gone.id));
        }
      }),
  };
}
