import { describe, expect, it } from 'vitest';
import { LAND_SCALE, flightPath } from '../chordFlightPath';

const from = { x: 100, y: 600 };
const to = { x: 220, y: 300 };

describe('flightPath', () => {
  it('starts at the chip, full size and fully shown', () => {
    expect(flightPath(from, to, 0)).toEqual({ x: 100, y: 600, scale: 1, opacity: 1 });
  });

  it('lands on the pill at pill size, faded into the real pill', () => {
    const end = flightPath(from, to, 1);
    expect(end.x).toBeCloseTo(220);
    expect(end.y).toBeCloseTo(300);
    expect(end.scale).toBe(LAND_SCALE);
    expect(end.opacity).toBe(0);
  });

  it('rises above the straight line on the way, by at most 90 pt', () => {
    const mid = flightPath(from, to, 0.5);
    const straight = (from.y + to.y) / 2;
    expect(mid.y).toBeLessThan(straight);
    expect(straight - mid.y).toBeLessThanOrEqual(90);
    expect(flightPath({ x: 0, y: 0 }, { x: 0, y: 2000 }, 0.5).y).toBeCloseTo(1000 - 90);
  });

  it('clamps time outside 0..1', () => {
    expect(flightPath(from, to, -1)).toEqual(flightPath(from, to, 0));
    expect(flightPath(from, to, 2)).toEqual(flightPath(from, to, 1));
  });

  it('stays fully shown until near the end', () => {
    expect(flightPath(from, to, 0.8).opacity).toBe(1);
    expect(flightPath(from, to, 0.9).opacity).toBeGreaterThan(0);
    expect(flightPath(from, to, 0.9).opacity).toBeLessThan(1);
  });
});
