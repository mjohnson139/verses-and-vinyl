import { describe, expect, it } from 'vitest';
import { BAR_HEIGHT, BAR_KEYBOARD_GAP, BAR_REST_GAP, CARET_CLEARANCE, barOpenedOffset, foldAmount } from '../keyboardLayout';

describe('barOpenedOffset', () => {
  it('lands the bar BAR_KEYBOARD_GAP above the keyboard from its resting padding', () => {
    // The resting gap is BAR_REST_GAP + inset; the keyboard's height covers the inset too.
    for (const inset of [0, 20, 34]) {
      const restingGap = BAR_REST_GAP + inset;
      expect(restingGap - barOpenedOffset(inset)).toBe(BAR_KEYBOARD_GAP);
    }
  });
});

describe('CARET_CLEARANCE', () => {
  it('keeps the caret line 24 pt above the bar', () => {
    expect(CARET_CLEARANCE).toBe(BAR_KEYBOARD_GAP + BAR_HEIGHT + 24);
  });
});

describe('foldAmount', () => {
  it('follows the keyboard while a lyric line has focus', () => {
    expect(foldAmount(1, 0.4, 0)).toBe(0.4);
    expect(foldAmount(1, 1, 0)).toBe(1);
  });
  it('does not fold for typing when there is no keyboard', () => {
    expect(foldAmount(1, 0, 0)).toBe(0);
  });
  it('does not fold when the keyboard is up for another field', () => {
    expect(foldAmount(0, 1, 0)).toBe(0);
  });
  it('lets the picker win when it is further along', () => {
    expect(foldAmount(1, 0.3, 0.8)).toBe(0.8);
    expect(foldAmount(0, 0, 1)).toBe(1);
  });
  it('clamps to 0..1', () => {
    expect(foldAmount(1, 1.2, 0)).toBe(1);
    expect(foldAmount(1, -0.1, -0.5)).toBe(0);
  });
});
