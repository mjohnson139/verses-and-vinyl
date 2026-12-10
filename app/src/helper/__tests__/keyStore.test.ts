import { describe, expect, it } from 'vitest';
import { createMemoryKeyStore, keyName } from '../keyStore';

describe('key store (memory fake)', () => {
  it('has no key at first', async () => {
    expect(await createMemoryKeyStore().get('anthropic')).toBeNull();
  });

  it('saves, replaces and removes a key', async () => {
    const keys = createMemoryKeyStore();
    await keys.set('anthropic', 'sk-one');
    expect(await keys.get('anthropic')).toBe('sk-one');
    await keys.set('anthropic', 'sk-two');
    expect(await keys.get('anthropic')).toBe('sk-two');
    await keys.remove('anthropic');
    expect(await keys.get('anthropic')).toBeNull();
    await keys.remove('anthropic');
  });

  it('names the secure-store key by provider', () => {
    expect(keyName('anthropic')).toBe('helper.key.anthropic');
  });
});
