import { describe, expect, it } from 'vitest';
import { clockText, progress, seekAt, stepSeek } from '../playerMath';

describe('clockText', () => {
  it('formats minutes and seconds', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(9.9)).toBe('0:09');
    expect(clockText(62)).toBe('1:02');
    expect(clockText(178.4)).toBe('2:58');
    expect(clockText(3725)).toBe('1:02:05');
  });
  it('gives 0:00 for bad input', () => {
    expect(clockText(NaN)).toBe('0:00');
    expect(clockText(-4)).toBe('0:00');
    expect(clockText(Infinity)).toBe('0:00');
  });
});

describe('progress', () => {
  it('is time over duration, kept in 0..1', () => {
    expect(progress(30, 120)).toBe(0.25);
    expect(progress(200, 120)).toBe(1);
    expect(progress(-1, 120)).toBe(0);
    expect(progress(10, 0)).toBe(0);
  });
});

describe('seekAt', () => {
  it('maps a tap on the bar to a time', () => {
    expect(seekAt(50, 200, 120)).toBe(30);
    expect(seekAt(-10, 200, 120)).toBe(0);
    expect(seekAt(500, 200, 120)).toBe(120);
  });
  it('gives 0 before the bar or the demo has a size', () => {
    expect(seekAt(50, 0, 120)).toBe(0);
    expect(seekAt(50, 200, 0)).toBe(0);
  });
});

describe('stepSeek', () => {
  it('steps and stays inside the demo', () => {
    expect(stepSeek(30, 10, 120)).toBe(40);
    expect(stepSeek(5, -10, 120)).toBe(0);
    expect(stepSeek(115, 10, 120)).toBe(120);
    expect(stepSeek(NaN, 10, 120)).toBe(10);
    expect(stepSeek(30, 10, 0)).toBe(0);
  });
});
