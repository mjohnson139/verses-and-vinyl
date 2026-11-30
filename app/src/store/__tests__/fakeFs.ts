import type { Fs } from '../fs';

/** Thrown when the fake "kills the app" at the chosen step. */
export class Killed extends Error {
  constructor() {
    super('killed');
  }
}

const dirOf = (path: string) => path.slice(0, path.lastIndexOf('/'));

/**
 * An in-memory Fs. Every mutating call (writeText, move, remove, mkdirp) is
 * one step; when the step count reaches `killAt`, it throws `Killed`. A killed
 * writeText leaves half the text behind (a truncated write); the others do
 * nothing. `killAt` is an absolute step count: use `steps()` as the base.
 */
export function createFakeFs() {
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  let count = 0;
  let kill: number | null = null;

  const step = () => {
    count += 1;
    return kill !== null && count === kill;
  };

  const fs: Fs = {
    readText: (path) => files.get(path) ?? null,
    writeText(path, text) {
      const dying = step();
      if (!dirs.has(dirOf(path))) throw new Error(`no folder for ${path}`);
      files.set(path, dying ? text.slice(0, Math.floor(text.length / 2)) : text);
      if (dying) throw new Killed();
    },
    move(from, to) {
      if (step()) throw new Killed();
      const text = files.get(from);
      if (text === undefined) throw new Error(`no file at ${from}`);
      files.set(to, text);
      files.delete(from);
    },
    remove(path) {
      if (step()) throw new Killed();
      files.delete(path);
    },
    list(dir) {
      const names = new Set<string>();
      for (const p of [...files.keys(), ...dirs]) {
        if (p.startsWith(`${dir}/`)) names.add(p.slice(dir.length + 1).split('/')[0]!);
      }
      return [...names];
    },
    mkdirp(dir) {
      if (step()) throw new Killed();
      for (let d = dir; d.includes('/') && !dirs.has(d); d = dirOf(d)) dirs.add(d);
    },
  };

  return {
    fs,
    files,
    killAt(n: number | null) {
      kill = n;
    },
    steps: () => count,
  };
}
