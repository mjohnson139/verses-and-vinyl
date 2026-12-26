import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { barAt, createPadLight } from '../notePad';

describe('barAt', () => {
  it('finds the bar under the finger, and stays on the end bars past the edges', () => {
    expect([0, 39, 40, 200, 319].map((x) => barAt(x, 320, 8))).toEqual([0, 0, 1, 5, 7]);
    expect([-20, 320, 500].map((x) => barAt(x, 320, 8))).toEqual([0, 7, 7]);
  });
  it('gives null before the pad is measured', () => {
    expect(barAt(10, 0, 8)).toBeNull();
    expect(barAt(Number.NaN, 320, 8)).toBeNull();
  });
});

describe('createPadLight', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('lights the bars in turn, then none', () => {
    const lit: (number | null)[] = [];
    createPadLight((i) => lit.push(i)).run(3, 100);
    vi.runAllTimers();
    expect(lit).toEqual([0, 1, 2, null]);
  });

  it('a touch stops the scale lights, and its bar goes out after the finger lifts', () => {
    const lit: (number | null)[] = [];
    const light = createPadLight((i) => lit.push(i));
    light.run(8, 100);
    vi.advanceTimersByTime(150);
    light.press(5);
    vi.advanceTimersByTime(1000);
    expect([lit, light.held()]).toEqual([[0, 1, 5], 5]);
    light.lift();
    expect(light.held()).toBeNull();
    vi.runAllTimers();
    expect(lit).toEqual([0, 1, 5, null]);
  });
});
