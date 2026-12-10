import { createMemoryKeyStore } from './keyStore';

// The web build is for automated tests only. Never localStorage: a key must not be written to disk here.
export const deviceKeyStore = createMemoryKeyStore();
