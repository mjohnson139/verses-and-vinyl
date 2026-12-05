/**
 * The path a placed chord flies, from the chip to its letter: a straight line
 * lifted into a small arc, shrinking from chip size (42 pt high) to pill size
 * (21 pt), and fading out at the very end as the real pill pops in under it.
 * Pure, so it has unit tests; `ChordFlight` draws it.
 */

export interface FlightPoint {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

/** The pill is half the chip's height. */
export const LAND_SCALE = 0.5;
/** The share of the flight at which the token starts to fade into the real pill. */
const FADE_FROM = 0.85;

export function flightPath(from: { x: number; y: number }, to: { x: number; y: number }, t: number): FlightPoint {
  'worklet';
  const p = Math.min(1, Math.max(0, t));
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  // A higher arc for a longer flight, never more than 90 pt.
  const lift = Math.min(90, 24 + distance * 0.25);
  return {
    x: from.x + (to.x - from.x) * p,
    y: from.y + (to.y - from.y) * p - lift * Math.sin(Math.PI * p),
    scale: 1 + (LAND_SCALE - 1) * p,
    opacity: p < FADE_FROM ? 1 : (1 - p) / (1 - FADE_FROM),
  };
}

/** A pill starts 3 pt left of its letter (`ChordLine`). */
export const PILL_LEFT = 3;

/**
 * Where a chord placed on a letter lands: the middle of its pill, from the
 * letter's box and the pill row's middle (both in window coordinates). The
 * pill's width is estimated from the symbol (7 pt each side, about 8.5 pt a
 * character at 13 pt bold); a pill pushed right by a neighbour lands a little
 * off, and the token fades into it anyway.
 */
export function flightLanding(letter: { x: number }, pillY: number, symbol: string): { x: number; y: number } {
  return { x: letter.x - PILL_LEFT + (14 + Array.from(symbol).length * 8.5) / 2, y: pillY };
}
