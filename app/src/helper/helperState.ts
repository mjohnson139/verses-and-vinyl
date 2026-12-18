import type { Fs } from '../store/fs';
import type { KeyStore } from './keyStore';
import { PROVIDERS, SETTINGS_FILE, readSettings, writeSettings } from './settings';
import type { Provider, Settings } from './settings';

export interface HelperSnapshot {
  enabled: boolean;
  /** The provider the helper uses (epic #162). */
  provider: Provider;
  /** The OpenRouter model id the songwriter picked, or null. */
  model: string | null;
  /** The last 4 characters of the selected provider's saved key, or null with no key. The key itself is never held here. */
  keyTail: string | null;
}

export interface HelperState {
  getSnapshot(): HelperSnapshot;
  subscribe(listener: () => void): () => void;
  /** Switches the helper. The switch holds in memory even if the file cannot be written; false then. */
  setEnabled(enabled: boolean): boolean;
  /** Picks the provider. Each provider keeps its own key. False if the file cannot be written. */
  setProvider(provider: Provider): boolean;
  /** Picks the OpenRouter model. False if the file cannot be written. */
  setModel(model: string | null): boolean;
  /**
   * Saves a key (spaces trimmed) for `provider`, or for the selected provider. False if it is empty or too short to
   * be a key. Song demos save the OpenRouter key this way, with the helper off (#186).
   */
  saveKey(key: string, provider?: Provider): Promise<boolean>;
  removeKey(provider?: Provider): Promise<void>;
  /** The last 4 characters of a provider's saved key, or null. */
  keyTailFor(provider: Provider): string | null;
  /** The selected provider's saved key, for the call to that provider only. */
  getKey(): Promise<string | null>;
}

/** Keys are much longer than this; it only catches a paste of the wrong thing. */
export const MIN_KEY_LENGTH = 20;

export const keyTailOf = (key: string) => key.slice(-4);

/** The helper's settings (settings.json) and keys (key store), with a snapshot a screen can subscribe to. */
export function createHelperState(deps: { fs: Fs; root: string; keys: KeyStore }): HelperState {
  const { fs, root, keys } = deps;
  const initial = readSettings(fs, root).helper;
  let settings: Settings['helper'] = { ...initial };
  const tails: Record<Provider, string | null> = { anthropic: null, openrouter: null };
  const make = (): HelperSnapshot => ({ enabled: settings.enabled, provider: settings.provider, model: settings.model, keyTail: tails[settings.provider] });
  let snapshot: HelperSnapshot = make();
  const listeners = new Set<() => void>();
  const changedNow = () => {
    snapshot = make();
    listeners.forEach((l) => l());
  };
  const write = (next: Settings['helper']) => {
    settings = next;
    let written = true;
    try {
      // Keep the other parts of the file (song demos) as they are.
      writeSettings(fs, root, { ...readSettings(fs, root), helper: next });
    } catch {
      written = false;
    }
    changedNow();
    return written;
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
  const touched = new Set<Provider>();
  for (const p of PROVIDERS) {
    (fresh ? keys.remove(p).then(() => null) : keys.get(p))
      .then((key) => {
        if (touched.has(p)) return;
        tails[p] = key ? keyTailOf(key) : null;
        changedNow();
      })
      .catch(() => undefined);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setEnabled: (enabled) => write({ ...settings, enabled }),
    setProvider: (provider) => write({ ...settings, provider }),
    setModel: (model) => write({ ...settings, model }),
    async saveKey(key, provider) {
      const clean = key.trim();
      if (clean.length < MIN_KEY_LENGTH) return false;
      const p = provider ?? settings.provider;
      touched.add(p);
      await keys.set(p, clean);
      tails[p] = keyTailOf(clean);
      changedNow();
      return true;
    },
    async removeKey(provider) {
      const p = provider ?? settings.provider;
      touched.add(p);
      await keys.remove(p);
      // Check that the key store no longer has it. The screen says "Key removed" only when this passes.
      if ((await keys.get(p)) !== null) throw new Error('The key is still in the key store.');
      tails[p] = null;
      changedNow();
    },
    getKey: () => keys.get(settings.provider),
    keyTailFor: (provider) => tails[provider],
  };
}
