import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { duration, easing, spring } from './motion';
import { COLUMN, cardShadow, color, line, radius } from './theme';

const { stiffness, damping, mass } = spring.pop;
// Rises about 12 pt as it fades in; fades out when its parent unmounts it.
const ENTERING = FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] }).springify().stiffness(stiffness).damping(damping).mass(mass);
const EXITING = FadeOut.duration(duration.quick).easing(easing.exit);

/**
 * A card across the column, with an optional Undo (prototype `paintToast`, in the app's card look). Owner, 2026-12-12:
 * "square ish and take up the width". Text on the left, Undo on the right (docs/visual-identity.md, "Toast").
 */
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
    width: '100%',
    maxWidth: COLUMN - 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    backgroundColor: color.card,
    borderWidth: line.width,
    borderColor: line.color,
    borderRadius: radius.control,
    paddingVertical: 6,
    paddingLeft: 16,
    paddingRight: 6,
    ...cardShadow,
  },
  text: { flex: 1, color: color.ink, fontWeight: '700', fontSize: 15 },
  undo: { minHeight: 38, paddingHorizontal: 16, borderRadius: radius.tag, backgroundColor: color.chorusBg, justifyContent: 'center' },
  undoText: { color: color.chorusInk, fontWeight: '800', fontSize: 14 },
});
