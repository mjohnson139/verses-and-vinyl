import { useMemo, useSyncExternalStore } from 'react';
import { demoCounts } from './demoLibrary';
import { demoStore } from './deviceDemos';
import type { DemoInfo } from './demoStore';
import { musicEnabled } from './musicState';
import { useMusic } from './useMusic';

let seen = -1;
let cache: DemoInfo[] = [];

/** Every demo on the device, read again after each change to the demo store. One read for all screens. */
function snapshot(): DemoInfo[] {
  const v = demoStore.version();
  if (v !== seen) {
    seen = v;
    try {
      cache = demoStore.listAll();
    } catch {
      cache = [];
    }
  }
  return cache;
}

export function useAllDemos(): DemoInfo[] {
  return useSyncExternalStore(demoStore.subscribe, snapshot);
}

/**
 * True when the Song demos switch is on, and an OpenRouter key is saved or Suno is connected. Suno takes on this
 * device also count: they cost money, so they stay in view when the Suno sign-in ends.
 */
export function useMusicEnabled(): boolean {
  const music = useMusic();
  const all = useAllDemos();
  return musicEnabled(music) || (music.enabled && all.some((d) => d.suno));
}

/** Demos per song, for the marks on My Songs and on albums. Empty when Song demos is off (epic #168 R1). */
export function useDemoCounts(): ReadonlyMap<string, number> {
  const all = useAllDemos();
  const on = useMusicEnabled();
  return useMemo(() => (on ? demoCounts(all) : EMPTY), [on, all]);
}

const EMPTY: ReadonlyMap<string, number> = new Map();
