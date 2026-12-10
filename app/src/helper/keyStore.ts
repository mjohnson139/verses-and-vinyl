import type { Provider } from './settings';

/**
 * Where the songwriter's API keys live. The device adapter uses the keychain
 * (`deviceKeyStore.ts`). A key never goes in settings.json, a log, a backup,
 * an export or a song file.
 */
export interface KeyStore {
  get(provider: Provider): Promise<string | null>;
  set(provider: Provider, key: string): Promise<void>;
  remove(provider: Provider): Promise<void>;
}

/** The secure-store key name for a provider's key. */
export const keyName = (provider: Provider) => `helper.key.${provider}`;

/** Keeps keys in memory only. The web build (tests only) and the unit tests use it. */
export function createMemoryKeyStore(): KeyStore {
  const keys = new Map<Provider, string>();
  return {
    get: async (provider) => keys.get(provider) ?? null,
    set: async (provider, key) => void keys.set(provider, key),
    remove: async (provider) => void keys.delete(provider),
  };
}
