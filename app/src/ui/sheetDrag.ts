/**
 * The sheet's drag rules (ui/Sheet.tsx), pure so they can be tested. Each is a
 * worklet: the sheet runs them on the UI thread while the finger moves.
 */

/** A sheet flung down faster than this (pt/s), or dragged past this share of its height, closes. */
export const SHEET_CLOSE_VELOCITY = 900;
export const SHEET_CLOSE_SHARE = 0.3;
/** A fling only counts once the sheet has moved this far (pt), so a fast scroll that ends at the top doesn't close it. */
const FLING_MIN_TRAVEL = 4;
/** How far an upward drag may pull the sheet (pt), and how much of the finger's travel it follows. */
export const PULL_UP_MAX = 16;
const PULL_UP_RESISTANCE = 0.3;

/**
 * Where the sheet sits under the finger (translateY, 0 open): it follows a
 * downward drag from `base`, the finger's translation when the content reached
 * its top, and resists an upward one.
 */
export function sheetDragOffset(startY: number, translationY: number, base: number): number {
  'worklet';
  const drag = startY + translationY - base;
  return drag >= 0 ? drag : Math.max(-PULL_UP_MAX, drag * PULL_UP_RESISTANCE);
}

/** Whether letting go here closes the sheet: dragged far enough, or flung down. */
export function shouldCloseSheet(y: number, height: number, velocityY: number): boolean {
  'worklet';
  return y > height * SHEET_CLOSE_SHARE || (y > FLING_MIN_TRAVEL && velocityY > SHEET_CLOSE_VELOCITY);
}

/** How much of the sheet shows, 0..1, from its translateY and height: the scrim and the screen's `progress` follow it. */
export function sheetReveal(y: number, height: number): number {
  'worklet';
  if (height <= 0) return 0;
  return 1 - Math.min(1, Math.max(0, y / height));
}

/** Room kept above a sheet that shrinks for the keyboard (pt): its handle stays clear of the status bar and the Dynamic Island. */
export function sheetTopRoom(topInset: number): number {
  return Math.max(40, topInset + 8);
}
