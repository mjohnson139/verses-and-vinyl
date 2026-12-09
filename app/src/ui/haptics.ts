import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * The editor's few haptics, each a light touch (issue #57). They run on the
 * device only; the web build (tests only) stays silent. A failure is ignored:
 * a missing tick must never break an edit.
 */
const silent = Platform.OS === 'web';

function run(play: () => Promise<void>): void {
  if (silent) return;
  play().catch(() => undefined);
}

export const haptic = {
  /** A chord lands on a letter, or comes back with Undo. */
  land: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Each letter a nudge moves a chord. */
  tick: () => run(() => Haptics.selectionAsync()),
  /** A section is added or repeated, or made unique. */
  section: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A chord is removed. */
  remove: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  /** A version is saved: a record pressed into the crate. */
  save: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** A record slides out of its sleeve to be compared. */
  spin: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
  /** A nudge that can't go (another chord is there). */
  refuse: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
