import type { Fs } from '../store/fs';
import type { KeyStore } from './keyStore';
import { readSettings, writeSettings } from './settings';
import type { Provider } from './settings';

export interface HelperSnapshot {
  enabled: boolean;
  /** The last 4 characters of the saved key, or null with no key. The key itself is never held here. */
  keyTail: string | null;
}

export interface HelperState {
  getSnapshot(): HelperSnapshot;
  subscribe(listener: () => void): () => void;
  /** Switches the helper. The switch holds in memory even if the file cannot be written; false then. */
  setEnabled(enabled: boolean): boolean;
  /** Saves a key (spaces trimmed). False if it is empty or too short to be an Anthropic key. */
  saveKey(key: string): Promise<boolean>;
  removeKey(): Promise<void>;
  /** The saved key, for the call to Anthropic only. */
  getKey(): Promise<string | null>;
}

/** Anthropic keys are much longer than this; it only catches a paste of the wrong thing. */
export const MIN_KEY_LENGTH = 20;

export const keyTailOf = (key: string) => key.slice(-4);

/** The helper's switch (settings.json) and key (key store), with a snapshot a screen can subscribe to. */
export function createHelperState(deps: { fs: Fs; root: string; keys: KeyStore; provider?: Provider }): HelperState {
  const { fs, root, keys, provider = 'anthropic' } = deps;
  let snapshot: HelperSnapshot = { enabled: readSettings(fs, root).helper.enabled, keyTail: null };
  const listeners = new Set<() => void>();
  const update = (change: Partial<HelperSnapshot>) => {
    snapshot = { ...snapshot, ...change };
    listeners.forEach((l) => l());
  };

  keys
    .get(provider)
    .then((key) => update({ keyTail: key ? keyTailOf(key) : null }))
    .catch(() => undefined);

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setEnabled(enabled) {
      let written = true;
      try {
        writeSettings(fs, root, { version: 1, helper: { enabled, provider } });
      } catch {
        written = false;
      }
      update({ enabled });
      return written;
    },
    async saveKey(key) {
      const clean = key.trim();
      if (clean.length < MIN_KEY_LENGTH) return false;
      await keys.set(provider, clean);
      update({ keyTail: keyTailOf(clean) });
      return true;
    },
    async removeKey() {
      await keys.remove(provider);
      update({ keyTail: null });
    },
    getKey: () => keys.get(provider),
  };
}
