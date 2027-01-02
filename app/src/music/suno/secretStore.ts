/** Where the Suno sign-in lives: the device keychain on a phone, memory in tests. Never a file, a log or a backup. */
export type SecretName = 'client' | 'access' | 'refresh' | 'pending';
export const SECRET_NAMES: readonly SecretName[] = ['client', 'access', 'refresh', 'pending'];

export interface SecretStore {
  get(name: SecretName): Promise<string | null>;
  set(name: SecretName, value: string): Promise<void>;
  remove(name: SecretName): Promise<void>;
}

export function createMemorySecretStore(): SecretStore {
  const data = new Map<SecretName, string>();
  return {
    get: async (n) => data.get(n) ?? null,
    set: async (n, v) => void data.set(n, v),
    remove: async (n) => void data.delete(n),
  };
}
