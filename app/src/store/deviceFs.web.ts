import type { Fs } from './fs';
import { createMemoryFs } from './memoryFs';

const KEY = 'verses-and-vinyl:files';

// Web is only used by automated e2e tests; every access tolerates a missing or throwing localStorage.
const localStoragePersist = {
  load(): Record<string, string> | null {
    try {
      const raw = globalThis.localStorage?.getItem(KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : null;
    } catch {
      return null;
    }
  },
  save(files: Record<string, string>) {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(files));
    } catch {
      // Nothing to do: the in-memory copy still works.
    }
  },
};

export const deviceFs: Fs = createMemoryFs(localStoragePersist);
export const storeRoot = '/vv';
