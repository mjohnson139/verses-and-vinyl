/**
 * The three layouts, chosen from the window width (not the device), so Split View,
 * Slide Over and resizable windows get the right one (docs/plans/2026-12-05-phone-and-tablet-layouts.md).
 */
export type Layout = 'one' | 'wide' | 'split';

/** From this width (pt) the song column grows to the wide column. */
export const WIDE_FROM = 700;
/** From this width (pt) My Songs and the open song show side by side. */
export const SPLIT_FROM = 1000;
/** The width of the My Songs pane in two panes (pt). */
export const LIST_WIDTH = 320;

export function layoutFor(width: number): Layout {
  if (width >= SPLIT_FROM) return 'split';
  if (width >= WIDE_FROM) return 'wide';
  return 'one';
}

/** The song column's largest width (pt). In two panes the editor pane is at least 680 pt wide, so it gets the wide column. */
export function columnFor(layout: Layout): number {
  return layout === 'one' ? 560 : 680;
}
