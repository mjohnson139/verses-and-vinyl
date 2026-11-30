import { Directory, File, Paths } from 'expo-file-system';
import type { Fs } from './fs';

/** The app's private documents folder, without a trailing slash. */
export const storeRoot: string = Paths.document.uri.replace(/\/+$/, '');

export const deviceFs: Fs = {
  readText(path) {
    const file = new File(path);
    return file.exists ? file.textSync() : null;
  },
  writeText(path, text) {
    const file = new File(path);
    if (!file.exists) file.create();
    file.writeSync(text);
  },
  move(from, to) {
    // Not atomic: the native move removes `to`, then moves.
    new File(from).moveSync(new File(to), { overwrite: true });
  },
  remove(path) {
    const file = new File(path);
    if (file.exists) file.delete();
  },
  list(dir) {
    try {
      return new Directory(dir).list().map((entry) => entry.name);
    } catch {
      return [];
    }
  },
  mkdirp(dir) {
    new Directory(dir).create({ intermediates: true, idempotent: true });
  },
};
