import { createStore } from './core';
import { deviceFs, storeRoot } from './deviceFs';

export const store = createStore(deviceFs, storeRoot);

export type { ExportedAlbum, ExportedBand, ExportedSong, Store, SongEntry } from './core';
export { createStore, songEntry } from './core';
export type { Fs } from './fs';
