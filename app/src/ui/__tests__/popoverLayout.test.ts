import { describe, expect, it } from 'vitest';
import { POPOVER, placePopover } from '../popoverLayout';

const phone = { width: 390, height: 844 };
const tablet = { width: 1024, height: 1366 };
const insets = { top: 47, bottom: 34 };
const letter = (x: number, y: number) => ({ x, y, width: 10, height: 30 });

describe('placePopover', () => {
  it('goes below the anchor when it fits, its arrow on the anchor', () => {
    const p = placePopover(letter(190, 300), phone, insets, 300);
    expect(p.side).toBe('below');
    expect(p.edge).toBe(300 + 30 + POPOVER.gap + POPOVER.arrow);
    expect(p.left + p.arrowX).toBe(195);
    expect(p.maxHeight).toBeGreaterThanOrEqual(300);
  });

  it('is almost full width on a phone and 380 pt on a tablet', () => {
    expect(placePopover(letter(190, 300), phone, insets, 300).width).toBe(390 - 2 * POPOVER.margin);
    expect(placePopover(letter(500, 300), tablet, insets, 300).width).toBe(POPOVER.maxWidth);
  });

  it('centers on the anchor on a tablet', () => {
    const p = placePopover(letter(500, 300), tablet, insets, 300);
    expect(p.left).toBe(505 - POPOVER.maxWidth / 2);
    expect(p.arrowX).toBe(POPOVER.maxWidth / 2);
  });

  it('goes above when there is no room below', () => {
    const p = placePopover(letter(190, 600), phone, insets, 300);
    expect(p.side).toBe('above');
    expect(p.edge).toBe(600 - POPOVER.gap - POPOVER.arrow);
    expect(p.maxHeight).toBeGreaterThanOrEqual(300);
  });

  it('takes the side with more room when neither fits, and says how high it can be', () => {
    const small = { width: 390, height: 500 };
    const low = placePopover(letter(190, 330), small, insets, 400);
    expect(low.side).toBe('above');
    expect(low.maxHeight).toBe(330 - POPOVER.gap - POPOVER.arrow - insets.top - POPOVER.margin);
    const high = placePopover(letter(190, 120), small, insets, 400);
    expect(high.side).toBe('below');
    expect(high.edge + high.maxHeight).toBe(500 - insets.bottom - POPOVER.margin);
  });

  it('stays inside the screen at the left and right edges, the arrow still on the anchor', () => {
    const l = placePopover(letter(800, 300), tablet, insets, 300);
    expect(l.left + l.width).toBeLessThanOrEqual(tablet.width - POPOVER.margin);
    expect(l.left + l.arrowX).toBe(805);
    const atLeft = placePopover(letter(60, 300), tablet, insets, 300);
    expect(atLeft.left).toBe(POPOVER.margin);
    expect(atLeft.left + atLeft.arrowX).toBe(65);
  });

  it('keeps the arrow clear of the corners', () => {
    const p = placePopover(letter(0, 300), phone, insets, 300);
    expect(p.arrowX).toBe(POPOVER.radius);
    const q = placePopover(letter(385, 300), phone, insets, 300);
    expect(q.arrowX).toBe(q.width - POPOVER.radius);
  });

  it('never leaves the screen through the top or bottom', () => {
    for (let y = 0; y <= phone.height; y += 37) {
      const p = placePopover(letter(190, y), phone, insets, 320);
      if (p.side === 'below') expect(p.edge + p.maxHeight).toBeLessThanOrEqual(phone.height - insets.bottom - POPOVER.margin + 0.001);
      else expect(p.edge - p.maxHeight).toBeGreaterThanOrEqual(insets.top + POPOVER.margin - 0.001);
      expect(p.maxHeight).toBeGreaterThanOrEqual(0);
    }
  });
});
