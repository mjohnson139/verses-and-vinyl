import { Easing, ReduceMotion } from 'react-native-reanimated';

/**
 * The app's motion vocabulary: every duration, spring and curve the editor
 * uses comes from here, so things that move together share a feel. Each one
 * follows the system's Reduce Motion setting (`ReduceMotion.System`: with
 * Reduce Motion on, an animation jumps to its end). Motion that follows the
 * keyboard follows the system's own curve and needs none of these.
 */

/** Plain fades and slides, in ms. */
export const duration = {
  /** A toast or the edit sheet leaving. */
  quick: 160,
  /** The header folding when the keyboard isn't moving (a field change, a mode change). */
  base: 240,
  /** A scrim fading in under a sheet. */
  slow: 320,
} as const;

/** Material's standard curve: quick to start, gentle to land. */
export const easing = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  /** Leaving the screen: gentle to start, quick to go. */
  exit: Easing.bezier(0.3, 0, 1, 1),
} as const;

/** Timing configs, ready for `withTiming`. */
export const timing = {
  quick: { duration: duration.quick, easing: easing.exit, reduceMotion: ReduceMotion.System },
  base: { duration: duration.base, easing: easing.standard, reduceMotion: ReduceMotion.System },
  slow: { duration: duration.slow, easing: easing.standard, reduceMotion: ReduceMotion.System },
} as const;

/** Spring configs, ready for `withSpring` and for layout animations' `.springify()`. */
export const spring = {
  /**
   * A sheet coming up or settling back: about 0.38 s, the faintest overshoot,
   * close to an iPhone sheet. The song scroll and the header fold that go with
   * a sheet use the same spring, so the three move as one.
   */
  sheet: { stiffness: 275, damping: 30, mass: 1, reduceMotion: ReduceMotion.System },
  /** Something small arriving: a chord pill, with a little bounce. */
  pop: { stiffness: 420, damping: 18, mass: 0.8, reduceMotion: ReduceMotion.System },
  /** Something sliding to a new place: a nudged chord, the mode switch's thumb. */
  glide: { stiffness: 380, damping: 30, mass: 0.9, reduceMotion: ReduceMotion.System },
} as const;

/** A sheet flung down faster than this (pt/s), or dragged past this share of its height, closes. */
export const SHEET_CLOSE_VELOCITY = 900;
export const SHEET_CLOSE_SHARE = 0.3;
