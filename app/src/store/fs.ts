/**
 * The store's view of a file system: small, synchronous, and easy to fake.
 * The device adapter wraps expo-file-system (`deviceFs.ts`), the web build
 * keeps files in memory and localStorage (`deviceFs.web.ts`), and the tests
 * use an in-memory fake that can "kill" the app between any two calls.
 *
 * Paths are full paths joined with '/'. Nothing here is atomic: the store's
 * `writeSafe` and launch recovery make writes crash-safe on top of it.
 */
export interface Fs {
  /** The file's text, or null if there is no file at `path`. */
  readText(path: string): string | null;
  /** Creates or truncates the file. Its folder must exist. */
  writeText(path: string, text: string): void;
  /** Moves a file onto `to`, replacing any file there. Not atomic (on iOS: remove `to`, then move). */
  move(from: string, to: string): void;
  /** Removes a file. No-op if it is missing. */
  remove(path: string): void;
  /** The names (not paths) of the files and folders in `dir`; [] if `dir` is missing. */
  list(dir: string): string[];
  /** Creates `dir` and its parents. No-op if it exists. */
  mkdirp(dir: string): void;
}
