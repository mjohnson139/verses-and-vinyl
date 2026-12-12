import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { duration, easing, spring } from './motion';
import { color } from './theme';

const { stiffness, damping, mass } = spring.pop;
// Rises about 12 pt as it fades in; fades out when its parent unmounts it.
const ENTERING = FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] }).springify().stiffness(stiffness).damping(damping).mass(mass);
const EXITING = FadeOut.duration(duration.quick).easing(easing.exit);

/** A white pill like the song cards, with an optional Undo (prototype `paintToast`, in the app's card look: owner, 2026-12-12). */
/**
 * `bottom` lifts it above something fixed at the bottom of the screen (the Chords edit sheet and hint); `top` pins it
 * near the top instead (over the Arrange sheet's scrim, prototype `.toast`).
 */
export function Toast({ text, onUndo, bottom, top }: { text: string; onUndo?: () => void; bottom?: number; top?: number }) {
  return (
    <Animated.View style={[styles.wrap, top !== undefined ? { top } : { bottom: bottom ?? 28 }]} pointerEvents="box-none" entering={ENTERING} exiting={EXITING}>
      <View style={styles.pill} testID="toast" accessibilityRole="alert">
        <Text style={styles.text}>{text}</Text>
        {onUndo ? (
          <Pressable style={styles.undo} onPress={onUndo} testID="toast-undo" accessibilityRole="button">
            <Text style={styles.undoText}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 42,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    paddingVertical: 4,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: 999,
    // The cards' hard shadow, and a soft one so it lifts off the song under it.
    shadowColor: color.ink,
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  text: { flexShrink: 1, color: color.ink, fontWeight: '700', fontSize: 14 },
  undo: { height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: color.chorusBg, justifyContent: 'center' },
  undoText: { color: color.chorusInk, fontWeight: '800', fontSize: 13 },
});
