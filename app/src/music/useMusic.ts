import { useSyncExternalStore } from 'react';
import { deviceKeyStore } from '../helper/deviceKeyStore';
import { helperState } from '../helper/useHelper';
import { deviceFs, storeRoot } from '../store/deviceFs';
import { sunoAuth } from './suno/deviceSuno';
import { createMusicState, musicEnabled } from './musicState';
import type { MusicSnapshot } from './musicState';

/** The app's one song-demo state. It reads the key store again whenever the helper's key changes. */
export const musicState = createMusicState({ fs: deviceFs, root: storeRoot, keys: deviceKeyStore });
helperState.subscribe(() => void musicState.refreshKey());
sunoAuth.subscribe(() => musicState.setSuno(sunoAuth.isConnected()));
void sunoAuth.load().catch(() => undefined);

export function useMusic(): MusicSnapshot {
  return useSyncExternalStore(musicState.subscribe, musicState.getSnapshot);
}

/** True only when the Song demos switch is on, and an OpenRouter key is saved or Suno is connected. */
export function useMusicEnabled(): boolean {
  return musicEnabled(useMusic());
}
