import { useSyncExternalStore } from 'react';
import { deviceFs, storeRoot } from '../store/deviceFs';
import { deviceKeyStore } from './deviceKeyStore';
import { helperEnabled } from './gate';
import { createHelperState } from './helperState';
import type { HelperSnapshot, HelperState } from './helperState';

/** The app's one helper state: settings.json in the store folder, and the key in the key store. */
export const helperState: HelperState = createHelperState({ fs: deviceFs, root: storeRoot, keys: deviceKeyStore });

export function useHelper(): HelperSnapshot {
  return useSyncExternalStore(helperState.subscribe, helperState.getSnapshot);
}

/** True only when the switch is on and a key is saved. Every AI entry point uses this and renders nothing otherwise. */
export function useHelperEnabled(): boolean {
  return helperEnabled(useHelper());
}
