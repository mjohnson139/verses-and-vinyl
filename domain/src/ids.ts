import type { IdFactory } from './types';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * A random 12-character id made on the device (concept: "All ids are random
 * strings generated on the device"). Uses `crypto.getRandomValues` where the
 * runtime has it and falls back to `Math.random`, which Hermes always has.
 * Ids only need to be unique within one person's library, not unguessable.
 */
export const newId: IdFactory = () => {
  const bytes = new Uint8Array(12);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
};
