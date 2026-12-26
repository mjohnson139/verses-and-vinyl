/** The bar under `x` on a pad of `count` equal bars. Past an edge it is the last bar on that side; null before layout. */
export function barAt(x: number, width: number, count: number): number | null {
  if (!(width > 0) || !Number.isFinite(x)) return null;
  return Math.min(count - 1, Math.max(0, Math.floor((x / width) * count)));
}

const LIT_MS = 220;

/** Which bar is under the finger and which one is lit: by a touch, or in time with the scale. */
export interface PadLight {
  /** The bar under the finger, or null when no finger is down. */
  held(): number | null;
  press(index: number): void;
  /** The finger is up: the bar stays lit for a moment. */
  lift(): void;
  /** Lights `count` bars in turn, `stepMs` apart. */
  run(count: number, stepMs: number): void;
  off(): void;
  /** Stops the timers, for when the pad goes away. */
  dispose(): void;
}

export function createPadLight(setLit: (index: number | null) => void): PadLight {
  let finger: number | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  const dispose = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const later = (ms: number, index: number | null) => timers.push(setTimeout(() => setLit(index), ms));
  return {
    held: () => finger,
    press(index) {
      dispose();
      finger = index;
      setLit(index);
    },
    lift() {
      // A touch that never reached a bar leaves the scale's lights alone.
      if (finger === null) return;
      finger = null;
      dispose();
      later(LIT_MS, null);
    },
    run(count, stepMs) {
      dispose();
      for (let i = 0; i < count; i++) later(i * stepMs, i);
      later(count * stepMs + LIT_MS, null);
    },
    off() {
      dispose();
      setLit(null);
    },
    dispose,
  };
}
