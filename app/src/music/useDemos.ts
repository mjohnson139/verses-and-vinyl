import { useMemo, useSyncExternalStore } from 'react';
import { demoCounts } from './demoLibrary';
import { demoStore } from './deviceDemos';
import type { DemoInfo } from './demoStore';
import { useMusicEnabled } from './useMusic';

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

/** Demos per song, for the marks on My Songs and on albums. Empty when Song demos is off (epic #168 R1). */
export function useDemoCounts(): ReadonlyMap<string, number> {
  const all = useAllDemos();
  const on = useMusicEnabled();
  return useMemo(() => (on ? demoCounts(all) : EMPTY), [on, all]);
}

const EMPTY: ReadonlyMap<string, number> = new Map();
