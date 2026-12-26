import { useEffect, useState, useSyncExternalStore } from 'react';
import { readSettings, writeSettings } from '../helper/settings';
import { deviceFs, storeRoot } from '../store/deviceFs';
import { createNotePlayer } from './notePlayer';
import type { NotePlayer } from './notePlayerTypes';

/** A note player for this component. Its sounds stop when the component goes. */
export function useNotePlayer(): NotePlayer {
  const [player] = useState(createNotePlayer);
  useEffect(() => () => player.release(), [player]);
  return player;
}

let keySound: boolean | null = null;
const listeners = new Set<() => void>();
const getKeySound = () => (keySound ??= readSettings(deviceFs, storeRoot).keySound);

function setKeySound(on: boolean): void {
  keySound = on;
  try {
    writeSettings(deviceFs, storeRoot, { ...readSettings(deviceFs, storeRoot), keySound: on });
  } catch {
    // It still holds until the app closes.
  }
  listeners.forEach((l) => l());
}

/** Whether picking a key plays its scale: a choice for the device, not for the song. */
export function useKeySound(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore((l) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  }, getKeySound);
  return [on, setKeySound];
}
