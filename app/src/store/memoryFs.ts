import type { Fs } from './fs';

export interface MemoryPersist {
  load(): Record<string, string> | null;
  save(files: Record<string, string>): void;
}

/** A plain in-memory Fs. Folders are implied by file paths, plus any made with mkdirp. */
export function createMemoryFs(persist?: MemoryPersist): Fs {
  const files: Record<string, string> = { ...(persist?.load() ?? {}) };
  const dirs = new Set<string>();
  const save = () => persist?.save({ ...files });

  return {
    readText: (path) => (path in files ? files[path] : null),
    writeText(path, text) {
      files[path] = text;
      save();
    },
    move(from, to) {
      if (!(from in files)) return;
      files[to] = files[from];
      delete files[from];
      save();
    },
    remove(path) {
      if (!(path in files)) return;
      delete files[path];
      save();
    },
    list(dir) {
      const prefix = dir.replace(/\/+$/, '') + '/';
      const names = new Set<string>();
      for (const path of [...Object.keys(files), ...dirs]) {
        if (!path.startsWith(prefix) || path.length === prefix.length) continue;
        names.add(path.slice(prefix.length).split('/')[0]);
      }
      return [...names];
    },
    mkdirp(dir) {
      const parts = dir.split('/');
      for (let i = 2; i <= parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
    },
  };
}
