import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { duration, easing, spring } from "../ui/motion";
import { COLUMN, color } from "../ui/theme";
import { LetterContext } from "./ChordPicker";
import type { letterContext } from "./chordMode";

interface Props {
  symbol: string;
  context: ReturnType<typeof letterContext>;
  canLeft: boolean;
  canRight: boolean;
  onNudge: (dir: -1 | 1) => void;
  onSwap: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const { stiffness, damping, mass } = spring.sheet;
// Rises about 24 pt as it fades in; falls and fades out when the screen unmounts it.
const ENTERING = FadeInDown.withInitialValues({
  opacity: 0,
  transform: [{ translateY: 24 }],
})
  .springify()
  .stiffness(stiffness)
  .damping(damping)
  .mass(mass);
const EXITING = FadeOutDown.duration(duration.quick).easing(easing.exit);

/**
 * The dark sheet floating at the bottom while a chord is selected. No scrim,
 * so the other letters stay tappable (prototype `overlayHTML`, `.sheet.dark`).
 */
export function ChordEditSheet({
  symbol,
  context,
  canLeft,
  canRight,
  onNudge,
  onSwap,
  onDelete,
  onClose,
}: Props) {
  return (
    <Animated.View
      style={styles.wrap}
      pointerEvents="box-none"
      entering={ENTERING}
      exiting={EXITING}
    >
      <View
        style={styles.sheet}
        accessibilityLabel="Edit chord"
        testID="chord-edit"
      >
        <View style={styles.head}>
          <View style={styles.big}>
            <Text style={styles.bigText}>{symbol}</Text>
          </View>
          <View style={styles.sd}>
            <Text style={styles.sdText}>
              <LetterContext context={context} dark />
            </Text>
            <Text style={styles.sdText}>
              Nudge to slide it letter by letter
            </Text>
          </View>
          <Pressable
            style={styles.close}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Done editing chord"
          >
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
        <View style={styles.actions}>
          <Pressable
            style={[styles.sb, !canLeft && styles.off]}
            disabled={!canLeft}
            onPress={() => onNudge(-1)}
            testID="nudge-left"
            accessibilityRole="button"
            accessibilityLabel="Nudge chord left"
            accessibilityState={{ disabled: !canLeft }}
          >
            <Text style={styles.glyph}>‹</Text>
          </Pressable>
          <Pressable
            style={[styles.sb, !canRight && styles.off]}
            disabled={!canRight}
            onPress={() => onNudge(1)}
            testID="nudge-right"
            accessibilityRole="button"
            accessibilityLabel="Nudge chord right"
            accessibilityState={{ disabled: !canRight }}
          >
            <Text style={styles.glyph}>›</Text>
          </Pressable>
          <Pressable
            style={[styles.sb, styles.swap]}
            onPress={onSwap}
            testID="chord-swap"
            accessibilityRole="button"
          >
            <Text style={styles.swapText}>Swap</Text>
          </Pressable>
          <Pressable
            style={styles.sb}
            onPress={onDelete}
            testID="chord-delete"
            accessibilityRole="button"
            accessibilityLabel="Delete chord"
          >
            <Text style={[styles.glyph, styles.remove]}>🗑</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 12,
    alignItems: "center",
  },
  sheet: {
    width: "100%",
    maxWidth: COLUMN,
    backgroundColor: color.ink,
    borderRadius: 26,
    padding: 14,
    gap: 12,
    shadowColor: color.ink,
    shadowOpacity: 0.35,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  big: {
    backgroundColor: color.pink,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    shadowColor: color.bigShadow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 3 },
  },
  bigText: { fontSize: 26, lineHeight: 26, fontWeight: "800", color: "#fff" },
  sd: { flex: 1 },
  sdText: { fontSize: 14, lineHeight: 20, color: color.darkText },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 18, fontWeight: "800", color: "#fff" },
  actions: { flexDirection: "row", gap: 8 },
  sb: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    backgroundColor: color.darkButton,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { opacity: 0.35 },
  glyph: { fontSize: 28, lineHeight: 32, fontWeight: "700", color: "#fff" },
  swap: { backgroundColor: color.undo },
  swapText: { fontSize: 15, fontWeight: "800", color: color.ink },
  remove: { fontSize: 22, color: color.remove },
});
