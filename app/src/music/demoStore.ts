/**
 * Demos stay on the device, beside the songs: `demos/<songId>/<demoId>.<ext>` and a record `<demoId>.json`
 * (#183; decided 2026-12-14: audio is not in the backup). The audio file is written first, then the record, so a
 * kill between the two leaves no demo in the list. The record never holds the key.
 */
import { parseDemoSound } from '@verses-and-vinyl/domain';
import type { DemoSound } from '@verses-and-vinyl/domain';
import { isSunoPage } from './suno/config';

export interface DemoInfo {
  id: string;
  songId: string;
  /** ms since epoch. */
  at: number;
  model: string;
  /** File name, such as "d1.mp3". Empty for a Suno take that is not kept on this device. */
  file: string;
  mime: string;
  bytes: number;
  /** The sound settings that made it (#208). A demo from before #208 has none. */
  sound?: DemoSound;
  /** A take on the songwriter's Suno account (#242). It plays from Suno until the songwriter keeps it here. */
  suno?: SunoTake;
}

export interface SunoTake {
  clipId: string;
  /** 1 or 2: Suno makes two takes for each request. */
  take: number;
  status: 'making' | 'playable' | 'ready' | 'failed';
  /** The song's page on suno.com. */
  url?: string;
  /** Seconds. */
  duration?: number;
  error?: string;
}

/** True when the audio is on this device. */
export const isKept = (d: Pick<DemoInfo, 'file'>): boolean => d.file !== '';

export const DEMOS_DIR = 'demos';

/** The bytes side, so the rules here run in tests with a fake. */
export interface DemoFiles {
  writeBytes(path: string, bytes: Uint8Array): void;
  readText(path: string): string | null;
  writeText(path: string, text: string): void;
  move(from: string, to: string): void;
  remove(path: string): void;
  removeDir(path: string): void;
  list(dir: string): string[];
  mkdirp(dir: string): void;
}

const ID_RE = /^[\w-]{1,80}$/;
const TAKE_STATUS: readonly SunoTake['status'][] = ['making', 'playable', 'ready', 'failed'];

function parseSunoTake(x: unknown): SunoTake | null {
  const t = x as Partial<SunoTake> | null | undefined;
  if (!t || typeof t !== 'object' || typeof t.clipId !== 'string' || !ID_RE.test(t.clipId)) return null;
  const out: SunoTake = { clipId: t.clipId, take: t.take === 2 ? 2 : 1, status: TAKE_STATUS.includes(t.status!) ? t.status! : 'making' };
  if (typeof t.url === 'string' && isSunoPage(t.url)) out.url = t.url;
  if (typeof t.duration === 'number' && t.duration > 0) out.duration = t.duration;
  if (typeof t.error === 'string' && t.error) out.error = t.error.slice(0, 200);
  return out;
}

export function parseDemoInfo(text: string | null, songId: string): DemoInfo | null {
  if (!text) return null;
  try {
    const x = JSON.parse(text) as Partial<DemoInfo>;
    if (typeof x.id !== 'string' || !ID_RE.test(x.id) || x.songId !== songId) return null;
    const suno = parseSunoTake(x.suno);
    if (typeof x.file !== 'string' || !(/^[\w-]+\.(mp3|wav|flac)$/.test(x.file) || (x.file === '' && suno))) return null;
    const info: DemoInfo = {
      id: x.id,
      songId,
      at: typeof x.at === 'number' ? x.at : 0,
      model: typeof x.model === 'string' ? x.model : '',
      file: x.file,
      mime: typeof x.mime === 'string' ? x.mime : 'audio/mpeg',
      bytes: typeof x.bytes === 'number' ? x.bytes : 0,
    };
    const sound = parseDemoSound(x.sound);
    if (sound) info.sound = sound;
    if (suno) info.suno = suno;
    return info;
  } catch {
    return null;
  }
}

export interface DemoStore {
  /** The song's demos, newest first. */
  list(songId: string): DemoInfo[];
  save(songId: string, bytes: Uint8Array, meta: { id: string; at: number; model: string; mime: string; ext: string; sound?: DemoSound }): DemoInfo;
  /** Lists a Suno take with no audio file (#242). Called as soon as Suno gives its id, so a paid take is never lost. */
  saveTake(songId: string, meta: { id: string; at: number; model: string; suno: SunoTake; sound?: DemoSound }): DemoInfo;
  /** Changes what is known of a Suno take. Does nothing when the songwriter deleted it. */
  updateTake(songId: string, id: string, patch: Partial<Omit<SunoTake, 'clipId' | 'take'>>): void;
  /** Puts the audio of a Suno take on this device. False when the songwriter deleted the take while it came. */
  keepTake(songId: string, id: string, bytes: Uint8Array, kind: { mime: string; ext: string }): boolean;
  /** The Suno request of this song that has no result yet, as text (`suno/sunoJobs.ts`). Null removes it. */
  readJob(songId: string): string | null;
  writeJob(songId: string, text: string | null): void;
  remove(demo: DemoInfo): void;
  /**
   * Removes the demos of each song that `isDeleted` says was deleted (a tombstone), at launch. A song that is only
   * missing from the list (a damaged file, a file from a newer app, a read error) keeps its demos: they cost money.
   */
  prune(isDeleted: (songId: string) => boolean): number;
  /** The full path of a demo's audio file. */
  pathOf(demo: DemoInfo): string;
  /** Every demo on the device, of every song, newest first (the Demos screen, #185). */
  listAll(): DemoInfo[];
  /** Called after each save, remove and prune, so the Demos screen and the marks on My Songs update. */
  subscribe(listener: () => void): () => void;
  /** Goes up by one at each change. */
  version(): number;
}

/** Newest first; the two takes of one Suno request in order, take 1 first. */
export const newestFirst = (a: DemoInfo, b: DemoInfo): number => b.at - a.at || (a.suno?.take ?? 0) - (b.suno?.take ?? 0);

export function createDemoStore(files: DemoFiles, root: string): DemoStore {
  const dir = (songId: string) => `${root}/${DEMOS_DIR}/${songId}`;
  const listeners = new Set<() => void>();
  let changes = 0;
  const changed = () => {
    changes++;
    listeners.forEach((l) => l());
  };
  /** Temp file first, then a move, so a kill never leaves half a record. */
  const writeRecord = (info: DemoInfo) => {
    const path = `${dir(info.songId)}/${info.id}.json`;
    files.writeText(`${path}.tmp`, JSON.stringify(info));
    files.move(`${path}.tmp`, path);
  };
  const find = (songId: string, id: string): DemoInfo | undefined => store.list(songId).find((d) => d.id === id);
  const store: DemoStore = {
    list(songId) {
      if (!ID_RE.test(songId)) return [];
      const names = files.list(dir(songId));
      const out: DemoInfo[] = [];
      for (const n of names) {
        // On a phone, a move removes the old record first. After a kill at that point, only the new one is left, under
        // its temp name.
        const left = n.endsWith('.json.tmp') && !names.includes(n.slice(0, -4));
        if (!n.endsWith('.json') && !left) continue;
        const info = parseDemoInfo(files.readText(`${dir(songId)}/${n}`), songId);
        if (!info) continue;
        // A record with no audio file beside it is not a demo. A Suno take still plays from Suno.
        if (names.includes(info.file)) out.push(info);
        else if (info.suno) out.push({ ...info, file: '', bytes: 0 });
      }
      return out.sort(newestFirst);
    },
    save(songId, bytes, meta) {
      if (!ID_RE.test(songId) || !ID_RE.test(meta.id)) throw new Error('Bad id');
      const d = dir(songId);
      files.mkdirp(d);
      const file = `${meta.id}.${meta.ext}`;
      const info: DemoInfo = { id: meta.id, songId, at: meta.at, model: meta.model, file, mime: meta.mime, bytes: bytes.length };
      // Only the parsed snapshot goes in the record: the five sound fields and nothing else (#208, R3).
      const sound = meta.sound ? parseDemoSound(meta.sound) : null;
      if (sound) info.sound = sound;
      // Temp file first, then a move: a kill never leaves half an audio file under its real name.
      try {
        files.writeBytes(`${d}/${meta.id}.tmp`, bytes);
        files.move(`${d}/${meta.id}.tmp`, `${d}/${file}`);
        files.writeText(`${d}/${meta.id}.json`, JSON.stringify(info));
      } catch (e) {
        files.remove(`${d}/${meta.id}.tmp`);
        files.remove(`${d}/${file}`);
        files.remove(`${d}/${meta.id}.json`);
        throw e;
      }
      changed();
      return info;
    },
    saveTake(songId, meta) {
      if (!ID_RE.test(songId) || !ID_RE.test(meta.id)) throw new Error('Bad id');
      const info: DemoInfo = { id: meta.id, songId, at: meta.at, model: meta.model, file: '', mime: 'audio/mpeg', bytes: 0, suno: meta.suno };
      const sound = meta.sound ? parseDemoSound(meta.sound) : null;
      if (sound) info.sound = sound;
      files.mkdirp(dir(songId));
      writeRecord(info);
      changed();
      return info;
    },
    updateTake(songId, id, patch) {
      const info = find(songId, id);
      if (!info?.suno) return;
      const next: SunoTake = { ...info.suno, ...patch };
      if (JSON.stringify(next) === JSON.stringify(info.suno)) return;
      writeRecord({ ...info, suno: next });
      changed();
    },
    keepTake(songId, id, bytes, kind) {
      const info = find(songId, id);
      if (!info?.suno) return false;
      const d = dir(songId);
      const file = `${id}.${kind.ext}`;
      // The audio first, then the record that names it. If this stops part way, the take still plays from Suno.
      try {
        files.writeBytes(`${d}/${id}.tmp`, bytes);
        files.move(`${d}/${id}.tmp`, `${d}/${file}`);
        writeRecord({ ...info, file, mime: kind.mime, bytes: bytes.length });
      } catch (e) {
        // The audio cost a download, and a half-moved record can name it. So it stays; Keep writes over it, and Delete
        // removes it.
        files.remove(`${d}/${id}.tmp`);
        throw e;
      }
      changed();
      return true;
    },
    readJob: (songId) => (ID_RE.test(songId) ? files.readText(`${dir(songId)}/suno-job.txt`) : null),
    writeJob(songId, text) {
      if (!ID_RE.test(songId)) throw new Error('Bad id');
      const path = `${dir(songId)}/suno-job.txt`;
      if (text === null) return files.remove(path);
      files.mkdirp(dir(songId));
      files.writeText(path, text);
    },
    remove(demo) {
      const d = dir(demo.songId);
      try {
        files.remove(`${d}/${demo.id}.json.tmp`);
        files.remove(`${d}/${demo.id}.json`);
        if (demo.file) files.remove(`${d}/${demo.file}`);
        // Audio that a failed Keep left behind.
        else for (const ext of ['mp3', 'wav', 'flac']) files.remove(`${d}/${demo.id}.${ext}`);
      } finally {
        changed();
      }
    },
    prune(isDeleted) {
      let n = 0;
      for (const songId of files.list(`${root}/${DEMOS_DIR}`)) {
        if (!ID_RE.test(songId) || !isDeleted(songId)) continue;
        files.removeDir(dir(songId));
        n++;
      }
      if (n) changed();
      return n;
    },
    pathOf: (demo) => `${dir(demo.songId)}/${demo.file}`,
    listAll() {
      const out: DemoInfo[] = [];
      for (const songId of files.list(`${root}/${DEMOS_DIR}`)) out.push(...store.list(songId));
      return out.sort(newestFirst);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    version: () => changes,
  };
  return store;
}

/** In memory: the web build (tests only) and the unit tests. */
export function createMemoryDemoFiles(): DemoFiles & { bytesAt(path: string): Uint8Array | undefined } {
  const data = new Map<string, Uint8Array | string>();
  const dirs = new Set<string>();
  const childrenOf = (dir: string) => {
    const out = new Set<string>();
    for (const p of [...data.keys(), ...dirs]) if (p.startsWith(`${dir}/`)) out.add(p.slice(dir.length + 1).split('/')[0]!);
    return [...out];
  };
  return {
    writeBytes: (p, b) => void data.set(p, b.slice()),
    readText: (p) => {
      const v = data.get(p);
      return typeof v === 'string' ? v : null;
    },
    writeText: (p, t) => void data.set(p, t),
    move(from, to) {
      const v = data.get(from);
      if (v === undefined) throw new Error('No file');
      data.set(to, v);
      data.delete(from);
    },
    remove: (p) => void data.delete(p),
    removeDir(dir) {
      for (const p of [...data.keys()]) if (p.startsWith(`${dir}/`)) data.delete(p);
      for (const d of [...dirs]) if (d === dir || d.startsWith(`${dir}/`)) dirs.delete(d);
    },
    list: (dir) => childrenOf(dir),
    mkdirp(dir) {
      const parts = dir.split('/');
      for (let i = 1; i <= parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
    },
    bytesAt: (p) => {
      const v = data.get(p);
      return v instanceof Uint8Array ? v : undefined;
    },
  };
}
