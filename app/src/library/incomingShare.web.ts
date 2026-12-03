import type { IncomingFile } from './restore';

/** The web build can't receive shares from other apps. */
export function useIncomingFiles(onFiles: (files: IncomingFile[]) => void): void {}
