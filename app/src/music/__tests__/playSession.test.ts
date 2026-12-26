import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlaySession, firstPlayState } from '../playSession';
import type { PlayState } from '../playSession';

describe('createPlaySession', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const start = (songId: string) => {
    const heard: number[] = [];
    let state: PlayState = firstPlayState(songId);
    const s = createPlaySession(songId, (m) => heard.push(m), (next) => (state = next));
    const tap = (midi: number, ms = 100) => {
      s.press(midi);
      vi.advanceTimersByTime(ms);
      s.lift(midi);
    };
    return { s, heard, tap, state: () => state };
  };

  it('R8: records a tune and plays the same notes back', () => {
    const { s, heard, tap, state } = start('a');
    tap(50); // before Record: heard, but not in the tune
    s.record();
    [60, 64, 67].forEach((m) => tap(m));
    expect([state().mode, state().count]).toEqual(['recording', 3]);
    s.stop();
    expect(state().tune?.map((n) => n.midi)).toEqual([60, 64, 67]);
    heard.length = 0;
    s.play();
    expect(state().mode).toBe('playing');
    vi.runAllTimers();
    expect(heard).toEqual([60, 64, 67]);
    expect([state().mode, state().down.size]).toEqual(['ready', 0]);
  });

  it('R8: a recording with no notes keeps the old tune, and each song has its own', () => {
    const { s, tap, state } = start('b');
    s.record();
    tap(60);
    s.stop();
    s.record();
    s.stop();
    expect(state().tune).toHaveLength(1);
    expect(firstPlayState('b').tune).toHaveLength(1);
    expect(firstPlayState('c').tune).toBeNull();
  });

  it('stop ends the playback; a finger can play along on the same note', () => {
    const { s, heard, tap, state } = start('d');
    s.record();
    tap(60, 1000);
    tap(62, 1000);
    s.stop();
    s.play();
    vi.advanceTimersByTime(500);
    s.press(60);
    s.stop();
    expect([...state().down]).toEqual([60]);
    s.lift(60);
    expect(state().down.size).toBe(0);
    vi.runAllTimers();
    expect(heard).toEqual([60, 62, 60, 60]);
  });
});
