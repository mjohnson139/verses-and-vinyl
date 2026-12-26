import type { NotePlayer } from './notePlayerTypes';

/** The web build is for tests only: it plays nothing. Tests read each action from `__VV_E2E_NOTES__`. */
export function createNotePlayer(): NotePlayer {
  const log = (entry: string) => {
    const g = globalThis as { __VV_E2E_NOTES__?: string[] };
    (g.__VV_E2E_NOTES__ ??= []).push(entry);
  };
  return {
    prepare: () => undefined,
    note: (midi) => log(`note ${midi}`),
    scale: (key) => log(`scale ${key}`),
    stopScale: () => log('stop'),
    release: () => undefined,
  };
}
