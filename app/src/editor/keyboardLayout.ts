/** The section bar's height: 46 pt buttons and 7 pt padding on each side. */
export const BAR_HEIGHT = 60;
/** Bar bottom to keyboard top while the keyboard is up. */
export const BAR_KEYBOARD_GAP = 8;
/** Bar bottom to the bottom safe-area edge with no keyboard. */
export const BAR_REST_GAP = 14;
/** How far the caret line stays above the keyboard: clear of the bar, plus 24 pt of air. */
export const CARET_CLEARANCE = BAR_KEYBOARD_GAP + BAR_HEIGHT + 24;
/** The `nativeID` of every lyric line: the keyboard gesture area finds the focused field by it (iOS). */
export const LYRIC_NATIVE_ID = 'lyric-line';

/**
 * The `opened` offset for the bar's `KeyboardStickyView`. The bar rests
 * BAR_REST_GAP + insetBottom above the screen bottom, and the keyboard's
 * height includes the bottom inset, so this lands its bottom BAR_KEYBOARD_GAP
 * above the keyboard.
 */
export function barOpenedOffset(insetBottom: number): number {
  return BAR_REST_GAP + insetBottom - BAR_KEYBOARD_GAP;
}

/**
 * How folded the header is, 0 open to 1 folded: with a lyric line focused it
 * follows the keyboard's progress. With no keyboard, typing folds nothing. The
 * chord picker no longer folds it: it is a popover at the letter, and the song
 * stays still under it (#79).
 */
export function foldAmount(lyricFocus: number, keyboardProgress: number): number {
  'worklet';
  return Math.min(1, Math.max(0, lyricFocus * keyboardProgress));
}
