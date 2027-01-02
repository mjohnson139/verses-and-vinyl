import { useEffect, useRef, useState } from 'react';
import { IDLE } from './playerMath';
import type { DemoPlayback, DemoPlayerControls } from './playerMath';

type Log = { action: string; id?: string; uri?: string; seconds?: number }[];

/**
 * The web build is for tests only: a fake player with a 2-minute demo whose clock runs while it "plays". Tests read
 * each action from `__VV_E2E_PLAYER__`.
 */
export function useDemoPlayer(): DemoPlayerControls {
  const [playback, setPlayback] = useState<DemoPlayback>(IDLE);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const log = (entry: Log[number]) => {
    const g = globalThis as { __VV_E2E_PLAYER__?: Log };
    (g.__VV_E2E_PLAYER__ ??= []).push(entry);
  };
  const halt = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  const run = () => {
    halt();
    timer.current = setInterval(() => {
      setPlayback((p) => {
        const time = Math.min(p.duration, p.time + 0.25);
        if (time >= p.duration) {
          halt();
          return { ...p, time: 0, playing: false };
        }
        return { ...p, time };
      });
    }, 250);
  };
  useEffect(
    () => () => {
      halt();
      log({ action: 'release' });
    },
    [],
  );

  const toggle = (id: string, uri: string) => {
      if (playback.current === id && playback.playing) {
        halt();
        log({ action: 'pause', id });
        setPlayback((p) => ({ ...p, playing: false }));
        return;
      }
      log({ action: 'play', id, uri });
      setPlayback((p) => (p.current === id ? { ...p, playing: true, error: null } : { current: id, playing: true, time: 0, duration: 120, error: null }));
      run();
  };
  return {
    playback,
    toggle,
    toggleStream: (id, source) => toggle(id, source.uri),
    seek(seconds) {
      log({ action: 'seek', seconds });
      setPlayback((p) => (p.current ? { ...p, time: seconds } : p));
    },
    stop() {
      halt();
      log({ action: 'stop' });
      setPlayback(IDLE);
    },
  };
}
