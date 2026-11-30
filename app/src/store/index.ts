import { createStore } from './core';
import { deviceFs, storeRoot } from './deviceFs';

export const store = createStore(deviceFs, storeRoot);

export type { Store, SongEntry } from './core';
export { createStore } from './core';
export type { Fs } from './fs';
