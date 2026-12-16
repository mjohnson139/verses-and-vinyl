/**
 * Demos stay on the device, beside the songs: `demos/<songId>/<demoId>.<ext>` and a record `<demoId>.json`
 * (#183; decided 2026-12-14: audio is not in the backup). The audio file is written first, then the record, so a
 * kill between the two leaves no demo in the list. The record never holds the key.
 */
export interface DemoInfo {
  id: string;
  songId: string;
  /** ms since epoch. */
  at: number;
  model: string;
  /** File name, such as "d1.mp3". */
  file: string;
  mime: string;
  bytes: number;
}

export const DEMOS_DIR = 'demos';

/** The bytes side, so the rules here run in tests with a fake. */
export interface DemoFiles {
  writeBytes(path: string, bytes: Uint8Array): void;
  readText(path: string): string | null;
  writeText(path: string, text: string): void;
  remove(path: string): void;
  removeDir(path: string): void;
  list(dir: string): string[];
  mkdirp(dir: string): void;
}

const ID_RE = /^[\w-]{1,80}$/;

export function parseDemoInfo(text: string | null, songId: string): DemoInfo | null {
  if (!text) return null;
  try {
    const x = JSON.parse(text) as Partial<DemoInfo>;
    if (typeof x.id !== 'string' || !ID_RE.test(x.id) || x.songId !== songId) return null;
    if (typeof x.file !== 'string' || !/^[\w-]+\.(mp3|wav|flac)$/.test(x.file)) return null;
    return {
      id: x.id,
      songId,
      at: typeof x.at === 'number' ? x.at : 0,
      model: typeof x.model === 'string' ? x.model : '',
      file: x.file,
      mime: typeof x.mime === 'string' ? x.mime : 'audio/mpeg',
      bytes: typeof x.bytes === 'number' ? x.bytes : 0,
    };
  } catch {
    return null;
  }
}

export interface DemoStore {
  /** The song's demos, newest first. */
  list(songId: string): DemoInfo[];
  save(songId: string, bytes: Uint8Array, meta: { id: string; at: number; model: string; mime: string; ext: string }): DemoInfo;
  remove(demo: DemoInfo): void;
  /** Removes the demos of every song that is not in `liveSongIds` (deleted songs), at launch. */
  prune(liveSongIds: readonly string[]): number;
  /** The full path of a demo's audio file. */
  pathOf(demo: DemoInfo): string;
}

export function createDemoStore(files: DemoFiles, root: string): DemoStore {
  const dir = (songId: string) => `${root}/${DEMOS_DIR}/${songId}`;
  return {
    list(songId) {
      if (!ID_RE.test(songId)) return [];
      const names = files.list(dir(songId));
      const out: DemoInfo[] = [];
      for (const n of names) {
        if (!n.endsWith('.json')) continue;
        const info = parseDemoInfo(files.readText(`${dir(songId)}/${n}`), songId);
        // A record with no audio file beside it is not a demo.
        if (info && names.includes(info.file)) out.push(info);
      }
      return out.sort((a, b) => b.at - a.at);
    },
    save(songId, bytes, meta) {
      if (!ID_RE.test(songId) || !ID_RE.test(meta.id)) throw new Error('Bad id');
      const d = dir(songId);
      files.mkdirp(d);
      const file = `${meta.id}.${meta.ext}`;
      files.writeBytes(`${d}/${file}`, bytes);
      const info: DemoInfo = { id: meta.id, songId, at: meta.at, model: meta.model, file, mime: meta.mime, bytes: bytes.length };
      files.writeText(`${d}/${meta.id}.json`, JSON.stringify(info));
      return info;
    },
    remove(demo) {
      const d = dir(demo.songId);
      files.remove(`${d}/${demo.id}.json`);
      files.remove(`${d}/${demo.file}`);
    },
    prune(liveSongIds) {
      const live = new Set(liveSongIds);
      let n = 0;
      for (const songId of files.list(`${root}/${DEMOS_DIR}`)) {
        if (live.has(songId)) continue;
        files.removeDir(dir(songId));
        n++;
      }
      return n;
    },
    pathOf: (demo) => `${dir(demo.songId)}/${demo.file}`,
  };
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
