import { keyboardNotes } from '@verses-and-vinyl/domain';

/** The play screen's keys (#256): what they are, where they are, and which finger is on which one. Pure. */
export interface PlayKey {
  id: string;
  name: string;
  midi: number;
  /** `big`: a note of the song's key. `small`: a note outside it. */
  size: 'big' | 'small';
  home: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The room between the two rows of keys. */
const ROW_GAP = 10;
/** A small key against a big one. */
const SMALL_WIDTH = 0.68;
const SMALL_HEIGHT = 0.52;

/**
 * Two octaves of the key, the higher one above the lower one, in a pad `width` x `height`. Each row has 8 big keys,
 * so the key note is at both ends. Small keys come after the big ones: they are drawn on top.
 */
export function layoutKeys(songKey: string, octave: number, width: number, height: number): PlayKey[] {
  const notes = keyboardNotes(songKey);
  if (!notes || !(width > 0) || !(height > 0)) return [];
  const rowHeight = (height - ROW_GAP) / 2;
  const w = width / notes.scale.length;
  return [0, 1].flatMap((row) => {
    const y = row === 0 ? rowHeight + ROW_GAP : 0;
    const up = 12 * (octave + row);
    const big = notes.scale.map((n, i): PlayKey => ({
      id: `${row}-${i}`,
      name: n.name,
      midi: n.midi + up,
      size: 'big',
      home: i === 0 || i === notes.scale.length - 1,
      x: i * w,
      y,
      width: w,
      height: rowHeight,
    }));
    const small = notes.between.map((n): PlayKey => ({
      id: `${row}-${n.after}s`,
      name: n.name,
      midi: n.midi + up,
      size: 'small',
      home: false,
      x: (n.after + 1) * w - (w * SMALL_WIDTH) / 2,
      y,
      width: w * SMALL_WIDTH,
      height: rowHeight * SMALL_HEIGHT,
    }));
    return [...big, ...small];
  });
}

const holds = (k: PlayKey, x: number, y: number) => x >= k.x && x < k.x + k.width && y >= k.y && y < k.y + k.height;

/** The key under a finger; a small key wins over the big keys below it. Just outside the pad, or between the rows, it is the nearest key. */
export function keyAt(keys: readonly PlayKey[], x: number, y: number): PlayKey | null {
  if (!keys.length || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const hit = keys.find((k) => k.size === 'small' && holds(k, x, y)) ?? keys.find((k) => k.size === 'big' && holds(k, x, y));
  if (hit) return hit;
  const far = (k: PlayKey) => Math.max(k.x - x, 0, x - k.x - k.width) + Math.max(k.y - y, 0, y - k.y - k.height);
  return keys.filter((k) => k.size === 'big').reduce((best, k) => (far(k) < far(best) ? k : best));
}

/** Which key each finger is on. `press` and `lift` are told once for each key a finger comes to or leaves. */
export interface Fingers {
  /** The keys that are on the screen now. */
  show(keys: readonly PlayKey[]): void;
  /** A finger lands or moves, at a place on the pad. */
  touch(finger: number, x: number, y: number): void;
  /** A finger lands on a key, or slides to it. Null: it is on no key. */
  at(finger: number, key: PlayKey | null): void;
  up(finger: number): void;
  allUp(): void;
}

export function createFingers(press: (key: PlayKey) => void, lift: (key: PlayKey) => void): Fingers {
  let shown: readonly PlayKey[] = [];
  const on = new Map<number, PlayKey>();
  const up = (finger: number) => {
    const key = on.get(finger);
    if (!key) return;
    on.delete(finger);
    // Another finger may hold the same key.
    if (![...on.values()].some((k) => k.id === key.id)) lift(key);
  };
  const at = (finger: number, key: PlayKey | null) => {
    if (!key || on.get(finger)?.id === key.id) return;
    up(finger);
    on.set(finger, key);
    press(key);
  };
  return {
    show: (keys) => {
      shown = keys;
    },
    touch: (finger, x, y) => at(finger, keyAt(shown, x, y)),
    at,
    up,
    allUp: () => [...on.keys()].forEach(up),
  };
}
