import type { Fs } from '../store/fs';
import type { KeyStore } from './keyStore';
import { SETTINGS_FILE, readSettings, writeSettings } from './settings';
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

  // On iOS a keychain item stays after the app is deleted, but the store folder does not. With no settings file,
  // the app is new on this device (or was deleted and installed again): a key that is still there is removed, so a
  // key the songwriter thought was gone never comes back. A key can be saved only with the switch on, which writes it.
  let fresh = false;
  try {
    fresh = fs.readText(`${root}/${SETTINGS_FILE}`) === null;
  } catch {
    fresh = false;
  }
  // A save or remove that ends first wins over this first read.
  let changed = false;
  (fresh ? keys.remove(provider).then(() => null) : keys.get(provider))
    .then((key) => {
      if (!changed) update({ keyTail: key ? keyTailOf(key) : null });
    })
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
      changed = true;
      await keys.set(provider, clean);
      update({ keyTail: keyTailOf(clean) });
      return true;
    },
    async removeKey() {
      changed = true;
      await keys.remove(provider);
      // Check that the key store no longer has it. The screen says "Key removed" only when this passes.
      if ((await keys.get(provider)) !== null) throw new Error('The key is still in the key store.');
      update({ keyTail: null });
    },
    getKey: () => keys.get(provider),
  };
}
