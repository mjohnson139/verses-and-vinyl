import { PULL_UP_MAX, SHEET_CLOSE_SHARE, SHEET_CLOSE_VELOCITY, sheetDragOffset, sheetReveal, sheetTopRoom, shouldCloseSheet } from '../sheetDrag';

describe('sheetDragOffset', () => {
  it('follows a downward drag from where the content reached its top', () => {
    expect(sheetDragOffset(0, 120, 0)).toBe(120);
    expect(sheetDragOffset(0, 120, 40)).toBe(80);
  });

  it('starts from where the sheet was when the drag began', () => {
    expect(sheetDragOffset(30, 20, 0)).toBe(50);
  });

  it('resists an upward drag, and stops it at the limit', () => {
    expect(sheetDragOffset(0, -10, 0)).toBeCloseTo(-3);
    expect(sheetDragOffset(0, -500, 0)).toBe(-PULL_UP_MAX);
  });
});

describe('shouldCloseSheet', () => {
  const h = 400;

  it('closes past the share of its height, and springs back short of it', () => {
    expect(shouldCloseSheet(h * SHEET_CLOSE_SHARE + 1, h, 0)).toBe(true);
    expect(shouldCloseSheet(h * SHEET_CLOSE_SHARE - 1, h, 0)).toBe(false);
  });

  it('closes on a fling down once the sheet has moved', () => {
    expect(shouldCloseSheet(10, h, SHEET_CLOSE_VELOCITY + 1)).toBe(true);
    expect(shouldCloseSheet(10, h, SHEET_CLOSE_VELOCITY - 1)).toBe(false);
  });

  it("doesn't close on a fling that never moved the sheet (the content was scrolling)", () => {
    expect(shouldCloseSheet(0, h, 3000)).toBe(false);
  });

  it("doesn't close on a fling up", () => {
    expect(shouldCloseSheet(10, h, -3000)).toBe(false);
  });
});

describe('sheetReveal', () => {
  it('is 1 open, 0 closed, and in between while it moves', () => {
    expect(sheetReveal(0, 400)).toBe(1);
    expect(sheetReveal(400, 400)).toBe(0);
    expect(sheetReveal(100, 400)).toBe(0.75);
  });

  it('stays within 0..1 below the screen and pulled up', () => {
    expect(sheetReveal(900, 400)).toBe(0);
    expect(sheetReveal(-16, 400)).toBe(1);
  });

  it('is 0 before the sheet is measured', () => {
    expect(sheetReveal(0, 0)).toBe(0);
  });
});

describe('sheetTopRoom', () => {
  it('keeps the handle below the Dynamic Island, and some room on a screen with no inset', () => {
    expect([59, 47, 20, 0].map(sheetTopRoom)).toEqual([67, 55, 40, 40]);
  });
});
