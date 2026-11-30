import { newId } from '../ids';

describe('newId', () => {
  it('makes 12-character lowercase ids', () => {
    expect(newId()).toMatch(/^[0-9a-z]{12}$/);
  });

  it('does not repeat across many calls', () => {
    const ids = new Set(Array.from({ length: 5000 }, newId));
    expect(ids.size).toBe(5000);
  });

  it('works without crypto (falls back to Math.random)', () => {
    const c = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(newId()).toMatch(/^[0-9a-z]{12}$/);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: c, configurable: true });
    }
  });
});
