/**
 * Where a popover goes: next to its anchor, inside the screen, with its arrow
 * on the anchor. Pure, so the rules have unit tests; `Popover.tsx` draws it.
 * All values are in pt, in the coordinates of the view the popover is drawn in.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  bottom: number;
}

export const POPOVER = {
  /** The widest a popover gets (a tablet). A phone gets the screen less `margin` on each side. */
  maxWidth: 380,
  /** The least room between a popover and the edge of the screen or the safe area. */
  margin: 12,
  /** Room between the anchor and the tip of the arrow. */
  gap: 4,
  /** How far the arrow sticks out of the popover. */
  arrow: 9,
  /** The popover's corner radius: the arrow stays this far from either end. */
  radius: 22,
} as const;

export interface Placement {
  /** Below the anchor (arrow on top) or above it (arrow at the bottom). */
  side: 'below' | 'above';
  left: number;
  width: number;
  /** Below: the popover's top edge. Above: its bottom edge (a y, not a distance from the bottom). */
  edge: number;
  /** The most the popover can be high on its side; taller content scrolls. */
  maxHeight: number;
  /** The arrow tip's x, from the popover's left edge. */
  arrowX: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Below the anchor if the content fits there, else above it, else on the side
 * with more room. Centered on the anchor, but kept inside the screen; the
 * arrow follows the anchor and stays clear of the corners.
 */
export function placePopover(anchor: Rect, screen: { width: number; height: number }, insets: Insets, contentHeight: number): Placement {
  'worklet';
  const { maxWidth, margin, gap, arrow, radius } = POPOVER;
  const width = Math.max(0, Math.min(maxWidth, screen.width - 2 * margin));
  const center = anchor.x + anchor.width / 2;
  const left = clamp(center - width / 2, margin, Math.max(margin, screen.width - margin - width));
  const arrowX = clamp(center - left, radius, Math.max(radius, width - radius));

  const belowEdge = anchor.y + anchor.height + gap + arrow;
  const aboveEdge = anchor.y - gap - arrow;
  const roomBelow = Math.max(0, screen.height - insets.bottom - margin - belowEdge);
  const roomAbove = Math.max(0, aboveEdge - insets.top - margin);
  const below = roomBelow >= contentHeight || (roomAbove < contentHeight && roomBelow >= roomAbove);
  return below
    ? { side: 'below', left, width, edge: belowEdge, maxHeight: roomBelow, arrowX }
    : { side: 'above', left, width, edge: aboveEdge, maxHeight: roomAbove, arrowX };
}
