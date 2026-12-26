import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TUNE_MAX, createTuneRecorder, playTune, tuneLength } from '../tune';

describe('createTuneRecorder', () => {
  it('R8: keeps pitch, start and length, from the first note', () => {
    const r = createTuneRecorder();
    r.press(60, 5000);
    r.lift(60, 5400);
    r.press(64, 5500);
    r.press(67, 5600); // two keys at once
    r.lift(64, 5900);
    const tune = r.finish(6000);
    expect(tune).toEqual([
      { midi: 60, start: 0, length: 400 },
      { midi: 64, start: 500, length: 400 },
      { midi: 67, start: 600, length: 400 },
    ]);
    expect(tuneLength(tune)).toBe(1000);
  });

  it('keeps each note of a quick repeat, and gives a quick tap a length', () => {
    const r = createTuneRecorder();
    r.press(60, 0);
    r.press(60, 100);
    r.lift(60, 110);
    expect(r.finish(500)).toEqual([
      { midi: 60, start: 0, length: 100 },
      { midi: 60, start: 100, length: 60 },
    ]);
  });

  it('is empty with no notes, ignores a lift of a key that was not down, and stops at the most notes', () => {
    const r = createTuneRecorder();
    r.lift(60, 10);
    expect(r.finish(20)).toEqual([]);
    const kept = Array.from({ length: TUNE_MAX + 5 }, (_, i) => r.press(60, i * 100));
    expect(kept.filter(Boolean)).toHaveLength(TUNE_MAX);
    expect(r.finish(1e9)).toHaveLength(TUNE_MAX);
  });
});

describe('playTune', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const listen = () => {
    const log: string[] = [];
    const began = Date.now();
    const at = (what: string) => log.push(`${Date.now() - began} ${what}`);
    return { log, on: { press: (m: number) => at(`down ${m}`), lift: (m: number) => at(`up ${m}`), done: () => at('done') } };
  };

  it('R8: plays back what was played, at the same times', () => {
    const { log, on } = listen();
    playTune([{ midi: 60, start: 0, length: 300 }, { midi: 60, start: 300, length: 100 }, { midi: 64, start: 350, length: 200 }], on);
    vi.runAllTimers();
    expect(log).toEqual(['0 down 60', '300 up 60', '300 down 60', '350 down 64', '400 up 60', '550 up 64', '550 done']);
  });

  it('a stop lifts what is down and plays no more', () => {
    const { log, on } = listen();
    const stop = playTune([{ midi: 60, start: 0, length: 300 }, { midi: 64, start: 500, length: 300 }], on);
    vi.advanceTimersByTime(100);
    stop();
    vi.runAllTimers();
    expect(log).toEqual(['0 down 60', '100 up 60']);
  });
});
