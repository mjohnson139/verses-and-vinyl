/**
 * Node runner. `npx --yes tsx@4 spikes/local-store/node/run.ts [--iterations 50]`
 * (node --experimental-strip-types can't resolve the domain's extensionless imports.)
 * Internal: `run.ts --cold <store> <root>` prints one cold library time in ms.
 */
import { spawnSync } from 'node:child_process';
import * as nodeFs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeData, generateLibrary } from '../shared/generate';
import { makeStore, runBench, STORE_NAMES, toMarkdown, type Env, type Fs, type Result, type Sql, type StoreName } from '../shared/bench';

const fs: Fs = {
  readText: (p) => nodeFs.readFileSync(p, 'utf8'),
  writeText: (p, t) => nodeFs.writeFileSync(p, t),
  replace: (from, to) => nodeFs.renameSync(from, to),
  remove: (p) => nodeFs.rmSync(p, { force: true }),
  exists: (p) => nodeFs.existsSync(p),
  list: (d) => nodeFs.readdirSync(d),
  mkdirp: (d) => void nodeFs.mkdirSync(d, { recursive: true }),
};

function openSql(path: string): Sql {
  const db = new DatabaseSync(path);
  return {
    exec: (sql) => db.exec(sql),
    run: (sql, ...p) => void db.prepare(sql).run(...p),
    all: <T>(sql: string, ...p: (string | number | null)[]) => db.prepare(sql).all(...p) as T[],
    first: <T>(sql: string, ...p: (string | number | null)[]) => (db.prepare(sql).get(...p) as T | undefined) ?? null,
    transaction(fn) {
      db.exec('BEGIN');
      try {
        fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => db.close(),
  };
}

const makeEnv = (root: string): Env => ({ root, fs, openSql, now: () => performance.now() });
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};

function percentile(sorted: number[], p: number) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] as number;
}

async function main() {
  const cold = process.argv.indexOf('--cold');
  if (cold >= 0) {
    const env = makeEnv(process.argv[cold + 2] as string);
    const store = makeStore(env, process.argv[cold + 1] as StoreName);
    const t0 = performance.now();
    store.library();
    console.log(performance.now() - t0);
    return;
  }

  const iterations = Number(arg('--iterations') ?? 50);
  const root = nodeFs.mkdtempSync(join(tmpdir(), 'vv-bench-'));
  try {
    const results = await runBench(makeEnv(root), { iterations, onProgress: (m) => console.error(m) });
    const script = fileURLToPath(import.meta.url);
    const coldRuns: Result[] = STORE_NAMES.map((store) => {
      const samples = Array.from({ length: 10 }, () => {
        const r = spawnSync('npx', ['--yes', 'tsx@4.23.15', script, '--cold', store, root], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(r.stderr);
        return Number(r.stdout.trim());
      });
      const sorted = samples.slice().sort((a, b) => a - b);
      return { store, op: 'library (fresh process, warm OS cache)', n: 10, p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), first: samples[0] as number };
    });
    const label = `Node ${process.version}, ${process.platform} ${process.arch}, ${iterations} iterations (json-scan and json-index are measured separately, each on its own files)`;
    const md = `${toMarkdown([...results, ...coldRuns], label)}\n\n${describeData(generateLibrary())}\n`;
    console.log(md);
    nodeFs.writeFileSync(join(fileURLToPath(new URL('.', import.meta.url)), 'results.md'), md);
  } finally {
    nodeFs.rmSync(root, { recursive: true, force: true });
  }
}

main();
