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
  /** A toast, the edit sheet or a popover leaving. Slower than a system default on purpose (owner, 2026-12-05: "a little slower"). */
  quick: 200,
  /** The header folding when the keyboard isn't moving (a field change), the linked banner opening. */
  base: 320,
  /** A placed chord flying from its chip to its letter. */
  flight: 420,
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
} as const;

/** Spring configs, ready for `withSpring` and for layout animations' `.springify()`. */
export const spring = {
  /**
   * A sheet coming up or settling back: about 0.5 s, the faintest overshoot.
   * Softer than an iPhone sheet (owner, 2026-12-05: the 0.38 s sheet felt
   * "abrupt"). The song scroll and the header fold that go with a sheet use
   * the same spring, so they move as one.
   */
  sheet: { stiffness: 180, damping: 25, mass: 1, reduceMotion: ReduceMotion.System },
  /** A popover growing out of its arrow: about 0.45 s, with a small, playful overshoot. */
  popover: { stiffness: 230, damping: 19, mass: 0.9, reduceMotion: ReduceMotion.System },
  /** Something small arriving: a chord pill, with a little bounce. */
  pop: { stiffness: 320, damping: 17, mass: 0.8, reduceMotion: ReduceMotion.System },
  /** Something sliding to a new place: a nudged chord, the mode switch's thumb, a popover moving to another letter. */
  glide: { stiffness: 260, damping: 26, mass: 0.9, reduceMotion: ReduceMotion.System },
} as const;

/**
 * The calm History sheet's one moment of joy (#89, the demo's "Native" History; research "What carries over from
 * the demo"): a new version slides down into the list while its small record makes a half turn. Nothing else moves.
 */
export const history = {
  /** The new row: from 14 pt above, and from transparent, in 380 ms. */
  slideIn: 380,
  slideFrom: 14,
  /** The new row's record: from -180° to 0° in 600 ms. */
  halfTurn: 600,
  turnFrom: -180,
  /** CSS `cubic-bezier(0.2, 0.8, 0.2, 1)`: quick out, a long soft landing. */
  curve: [0.2, 0.8, 0.2, 1] as const,
} as const;

export const historyEasing = Easing.bezier(...history.curve);

// The sheet's drag-to-close thresholds are with its other drag rules, in sheetDrag.ts.
