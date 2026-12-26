import { KEYS } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { createFingers, keyAt, layoutKeys } from '../playKeys';

describe('layoutKeys and keyAt', () => {
  it('R4: every key has two full octaves, and the middle of each key finds that key', () => {
    for (const key of KEYS) {
      const keys = layoutKeys(key, 0, 296, 260);
      const low = keys[0]!.midi;
      expect([...new Set(keys.map((k) => k.midi))].sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => low + i));
      for (const k of keys) expect(keyAt(keys, k.x + k.width / 2, k.y + k.height * (k.size === 'big' ? 0.8 : 0.5))?.id, `${key} ${k.id}`).toBe(k.id);
    }
  });

  it('R4: big keys are at least 36 wide and small ones 24 on the smallest phone', () => {
    const keys = layoutKeys('C major', 0, 296, 260);
    expect(Math.min(...keys.filter((k) => k.size === 'big').map((k) => k.width))).toBeGreaterThanOrEqual(36);
    expect(Math.min(...keys.filter((k) => k.size === 'small').map((k) => k.width))).toBeGreaterThanOrEqual(24);
  });

  it('the higher row is above, one octave up; Lower moves both', () => {
    const keys = layoutKeys('G major', 0, 320, 210);
    expect([keyAt(keys, 5, 205)!.midi, keyAt(keys, 5, 95)!.midi]).toEqual([55, 67]);
    expect(keyAt(layoutKeys('G major', -1, 320, 210), 5, 205)!.midi).toBe(43);
  });

  it('a finger between the rows or past an edge is on the nearest key', () => {
    const keys = layoutKeys('C major', 0, 320, 210);
    expect(keyAt(keys, -8, 205)!.midi).toBe(60);
    expect(keyAt(keys, 330, 300)!.midi).toBe(72);
    expect(keyAt(keys, 5, 101)!.midi).toBe(72);
    expect(keyAt([], 5, 5)).toBeNull();
    expect(layoutKeys('C major', 0, 0, 0)).toEqual([]);
  });
});

describe('createFingers', () => {
  const keys = layoutKeys('C major', 0, 320, 210);
  const start = () => {
    const log: string[] = [];
    return { log, f: createFingers((k) => log.push(`down ${k.name}`), (k) => log.push(`up ${k.name}`)) };
  };

  it('R4: two fingers play two keys, and each lifts its own', () => {
    const { log, f } = start();
    f.at(1, keys[0]!);
    f.at(2, keys[2]!);
    f.up(1);
    f.up(2);
    expect(log).toEqual(['down C', 'down E', 'up C', 'up E']);
  });

  it('a slide plays each key one time', () => {
    const { log, f } = start();
    for (const i of [0, 0, 1, 1, 2]) f.at(1, keys[i]!);
    f.allUp();
    expect(log).toEqual(['down C', 'up C', 'down D', 'up D', 'down E', 'up E']);
  });

  it('a key stays down while a second finger holds it', () => {
    const { log, f } = start();
    f.at(1, keys[0]!);
    f.at(2, keys[0]!);
    f.up(1);
    f.up(9);
    expect(log).toEqual(['down C', 'down C']);
    f.up(2);
    expect(log.at(-1)).toBe('up C');
  });

  it('R4: a touch plays the keys that are shown now', () => {
    const midi: number[] = [];
    const f = createFingers((k) => midi.push(k.midi), () => {});
    f.touch(1, 5, 200);
    expect(midi).toEqual([]);
    f.show(keys);
    f.touch(1, 5, 200);
    f.allUp();
    f.show(layoutKeys('C major', -1, 320, 210));
    f.touch(1, 5, 200);
    expect(midi).toEqual([60, 48]);
  });
});
