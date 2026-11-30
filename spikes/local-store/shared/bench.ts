/**
 * Three local stores and the benchmark. Written only against `Fs` and `Sql`, so Node and the
 * phone run identical code. Throwaway spike code (issue #8): not for the app.
 */
import type { Song, Version } from '../../../domain/src/types';
import { addVersion, MAX_VERSIONS } from '../../../domain/src/versions';
import { editSong, generateLibrary, HEAVY_SONGS, makeVersionAt, type Library } from './generate';

export interface Fs {
  readText(path: string): string;
  writeText(path: string, text: string): void;
  /** Rename `from` onto `to`, overwriting `to` if it exists. On the phone: delete `to` first, because expo-file-system `File.move` does not overwrite on iOS. */
  replace(from: string, to: string): void;
  remove(path: string): void;
  exists(path: string): boolean;
  list(dir: string): string[];
  mkdirp(dir: string): void;
}
type Param = string | number | null;
export interface Sql {
  exec(sql: string): void;
  run(sql: string, ...params: Param[]): void;
  all<T>(sql: string, ...params: Param[]): T[];
  first<T>(sql: string, ...params: Param[]): T | null;
  transaction(fn: () => void): void;
  close(): void;
}
export interface Env {
  root: string;
  fs: Fs;
  openSql(path: string): Sql;
  now(): number;
}
export type StoreName = 'json-scan' | 'json-index' | 'sqlite';
export interface Result { store: StoreName; op: string; n: number; p50: number; p95: number; first: number }
export interface SongEntry { id: string; title: string; updatedAt: number }
export interface VersionEntry { id: string; at: number; msg: string }

export interface Store {
  seed(lib: Library): void;
  library(): SongEntry[];
  open(id: string): Song;
  save(song: Song): void;
  saveVersion(songId: string, version: Version): void;
  history(songId: string): VersionEntry[];
  close(): void;
}

const entryOf = (s: Song): SongEntry => ({ id: s.id, title: s.title, updatedAt: s.updatedAt });

// ---- One JSON file per song. `withIndex` keeps index.json current on every save. ----
function jsonStore(env: Env, dir: string, withIndex: boolean): Store {
  const { fs } = env;
  const songFile = (id: string) => `${dir}/songs/${id}.json`;
  const versionDir = (id: string) => `${dir}/versions/${id}`;
  const indexFile = `${dir}/index.json`;
  let index: SongEntry[] | null = null;

  // Crash-safe write: a whole file under a temp name, then swapped in.
  const writeSafe = (path: string, text: string) => {
    fs.writeText(`${path}.tmp`, text);
    fs.replace(`${path}.tmp`, path);
  };
  const loadIndex = () => (index ??= JSON.parse(fs.readText(indexFile)) as SongEntry[]);

  return {
    seed(lib) {
      fs.mkdirp(`${dir}/songs`);
      fs.mkdirp(`${dir}/versions`);
      for (const song of lib.songs) {
        writeSafe(songFile(song.id), JSON.stringify(song));
        const versions = lib.versions[song.id] ?? [];
        if (versions.length) fs.mkdirp(versionDir(song.id));
        for (const v of versions) writeSafe(`${versionDir(song.id)}/${v.id}.json`, JSON.stringify(v));
      }
      index = lib.songs.map(entryOf);
      if (withIndex) writeSafe(indexFile, JSON.stringify(index));
    },
    library() {
      index = null; // nothing cached
      if (withIndex) return loadIndex();
      return fs
        .list(`${dir}/songs`)
        .filter((n) => n.endsWith('.json'))
        .map((n) => entryOf(JSON.parse(fs.readText(`${dir}/songs/${n}`)) as Song));
    },
    open: (id) => JSON.parse(fs.readText(songFile(id))) as Song,
    save(song) {
      writeSafe(songFile(song.id), JSON.stringify(song));
      if (!withIndex) return;
      const list = loadIndex();
      const at = list.findIndex((e) => e.id === song.id);
      if (at >= 0) list[at] = entryOf(song);
      else list.push(entryOf(song));
      writeSafe(indexFile, JSON.stringify(list));
    },
    saveVersion(songId, version) {
      const vdir = versionDir(songId);
      fs.mkdirp(vdir);
      writeSafe(`${vdir}/${version.id}.json`, JSON.stringify(version));
      // Ids sort by time, so the oldest files are first in a sorted listing.
      const names = fs.list(vdir).filter((n) => n.endsWith('.json')).sort();
      for (const name of names.slice(0, Math.max(0, names.length - MAX_VERSIONS))) fs.remove(`${vdir}/${name}`);
    },
    history(songId) {
      const vdir = versionDir(songId);
      return fs
        .list(vdir)
        .filter((n) => n.endsWith('.json'))
        .map((n) => JSON.parse(fs.readText(`${vdir}/${n}`)) as Version)
        .map((v) => ({ id: v.id, at: v.at, msg: v.msg }))
        .sort((a, b) => b.at - a.at);
    },
    close() {},
  };
}

// ---- One SQLite database, WAL. ----
function sqliteStore(env: Env, dir: string): Store {
  const path = `${dir}/songs.db`;
  let db: Sql | null = null;
  const conn = () => {
    if (!db) {
      db = env.openSql(path);
      // NORMAL: no fsync per commit, like the JSON writes (neither platform fsyncs them). Per connection.
      db.exec('PRAGMA synchronous = NORMAL');
    }
    return db;
  };
  const upsert = (s: Song) =>
    conn().run(
      'INSERT INTO songs (id, title, updatedAt, json) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(id) DO UPDATE SET title = excluded.title, updatedAt = excluded.updatedAt, json = excluded.json',
      s.id, s.title, s.updatedAt, JSON.stringify(s),
    );
  return {
    seed(lib) {
      env.fs.mkdirp(dir);
      const d = conn();
      d.exec('PRAGMA journal_mode = WAL');
      d.exec('CREATE TABLE songs (id TEXT PRIMARY KEY, title TEXT, updatedAt INTEGER, json TEXT)');
      d.exec('CREATE TABLE versions (id TEXT PRIMARY KEY, songId TEXT, at INTEGER, json TEXT)');
      d.exec('CREATE INDEX versions_song_at ON versions (songId, at)');
      d.transaction(() => {
        for (const song of lib.songs) {
          upsert(song);
          for (const v of lib.versions[song.id] ?? [])
            d.run('INSERT INTO versions (id, songId, at, json) VALUES (?, ?, ?, ?)', v.id, song.id, v.at, JSON.stringify(v));
        }
      });
    },
    library() {
      db?.close(); // a fresh open every time
      db = null;
      return conn().all<SongEntry>('SELECT id, title, updatedAt FROM songs');
    },
    open(id) {
      const row = conn().first<{ json: string }>('SELECT json FROM songs WHERE id = ?', id);
      return JSON.parse((row as { json: string }).json) as Song;
    },
    save(song) {
      conn().transaction(() => upsert(song));
    },
    saveVersion(songId, v) {
      const d = conn();
      d.transaction(() => {
        d.run('INSERT INTO versions (id, songId, at, json) VALUES (?, ?, ?, ?)', v.id, songId, v.at, JSON.stringify(v));
        d.run(
          'DELETE FROM versions WHERE songId = ? AND id NOT IN (SELECT id FROM versions WHERE songId = ? ORDER BY at DESC LIMIT ?)',
          songId, songId, MAX_VERSIONS,
        );
      });
    },
    history: (songId) =>
      conn().all<VersionEntry>(
        "SELECT id, at, json_extract(json, '$.msg') AS msg FROM versions WHERE songId = ? ORDER BY at DESC",
        songId,
      ),
    close() {
      db?.close();
      db = null;
    },
  };
}

export function makeStore(env: Env, name: StoreName): Store {
  const dir = `${env.root}/${name}`;
  return name === 'sqlite' ? sqliteStore(env, dir) : jsonStore(env, dir, name === 'json-index');
}
export const STORE_NAMES: StoreName[] = ['json-scan', 'json-index', 'sqlite'];

// ---- The benchmark ----
function percentile(sorted: number[], p: number) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] as number;
}

export async function runBench(env: Env, opts: { iterations: number; onProgress?: (msg: string) => void }): Promise<Result[]> {
  const lib = generateLibrary();
  const results: Result[] = [];
  const say = opts.onProgress ?? (() => {});
  const yieldUi = () => new Promise<void>((r) => setTimeout(r, 0)); // lets the phone repaint progress

  for (const name of STORE_NAMES) {
    const store = makeStore(env, name);
    const record = (op: string, samples: number[]) => {
      const sorted = samples.slice().sort((a, b) => a - b);
      results.push({ store: name, op, n: samples.length, p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), first: samples[0] as number });
    };
    const time = (fn: (i: number) => void) => {
      const samples: number[] = [];
      for (let i = 0; i < opts.iterations; i++) {
        const t0 = env.now();
        fn(i);
        samples.push(env.now() - t0);
      }
      return samples;
    };

    say(`${name}: seeding`);
    await yieldUi();
    const t0 = env.now();
    store.seed(lib);
    const seedMs = env.now() - t0;
    results.push({ store: name, op: 'seed (total)', n: 1, p50: seedMs, p95: seedMs, first: seedMs });
    store.close();

    const ids = lib.songs.map((s) => s.id);
    const heavy = ids.slice(0, HEAVY_SONGS);
    const latestAt = (id: string) => (lib.versions[id] as Version[]).at(-1)?.at ?? 0;
    const saved = new Map(lib.songs.map((s) => [s.id, s]));

    say(`${name}: library`);
    await yieldUi();
    record('library', time(() => { if (store.library().length !== ids.length) throw new Error('library size'); }));
    say(`${name}: open`);
    await yieldUi();
    record('open', time((i) => store.open(ids[(i * 7) % ids.length] as string)));
    say(`${name}: save`);
    await yieldUi();
    // Edits are made before the clock starts, so only the store's work is timed.
    const edits = Array.from({ length: opts.iterations }, (_, i) => {
      const id = ids[(i * 11) % ids.length] as string;
      const next = { ...editSong(saved.get(id) as Song, i), updatedAt: 2_000_000_000_000 + i };
      saved.set(id, next);
      return next;
    });
    record('save', time((i) => store.save(edits[i] as Song)));
    say(`${name}: saveVersion`);
    await yieldUi();
    const history = new Map(heavy.map((id) => [id, (lib.versions[id] as Version[]).slice().reverse()])); // newest first
    const newVersions = Array.from({ length: opts.iterations }, (_, i) => {
      const id = heavy[i % heavy.length] as string;
      const at = Math.max(latestAt(id), 3_000_000_000_000) + (i + 1) * 1000;
      const v = makeVersionAt(saved.get(id) as Song, at);
      history.set(id, addVersion(history.get(id) as Version[], v).versions);
      return { id, v };
    });
    record('saveVersion', time((i) => {
      const { id, v } = newVersions[i] as { id: string; v: Version };
      store.saveVersion(id, v);
    }));
    say(`${name}: history`);
    await yieldUi();
    record('history', time((i) => {
      const h = store.history(heavy[i % heavy.length] as string);
      if (h.length !== MAX_VERSIONS) throw new Error(`history length ${h.length}`);
    }));
    store.close();
  }
  return results;
}

export function toMarkdown(results: Result[], label: string): string {
  const f = (x: number) => x.toFixed(x < 10 ? 2 : 1);
  const rows = results.map((r) => `| ${r.store} | ${r.op} | ${r.n} | ${f(r.p50)} | ${f(r.p95)} | ${f(r.first)} |`);
  return [`### ${label}`, '', '| store | op | n | p50 ms | p95 ms | first ms |', '| --- | --- | ---: | ---: | ---: | ---: |', ...rows].join('\n');
}
