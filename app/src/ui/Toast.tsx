import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { duration, easing, spring } from "./motion";
import { color } from "./theme";

const { stiffness, damping, mass } = spring.pop;
// Rises about 12 pt as it fades in; fades out when its parent unmounts it.
const ENTERING = FadeInDown.withInitialValues({
  opacity: 0,
  transform: [{ translateY: 12 }],
})
  .springify()
  .stiffness(stiffness)
  .damping(damping)
  .mass(mass);
const EXITING = FadeOut.duration(duration.quick).easing(easing.exit);

/** The dark pill at the bottom of the library, with an optional Undo (prototype `paintToast`). */
/** `bottom` lifts it above something fixed at the bottom of the screen (the Chords edit sheet and hint). */
export function Toast({
  text,
  onUndo,
  bottom,
}: {
  text: string;
  onUndo?: () => void;
  bottom?: number;
}) {
  return (
    <Animated.View
      style={[styles.wrap, bottom !== undefined && { bottom }]}
      pointerEvents="box-none"
      entering={ENTERING}
      exiting={EXITING}
    >
      <View style={styles.pill} testID="toast" accessibilityRole="alert">
        <Text style={styles.text}>{text}</Text>
        {onUndo ? (
          <Pressable
            style={styles.undo}
            onPress={onUndo}
            testID="toast-undo"
            accessibilityRole="button"
          >
            <Text style={styles.undoText}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 28,
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 42,
    backgroundColor: color.ink,
    paddingVertical: 4,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: 999,
    shadowColor: color.ink,
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  text: { color: "#fff", fontWeight: "700", fontSize: 14 },
  undo: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: color.undo,
    justifyContent: "center",
  },
  undoText: { color: color.ink, fontWeight: "800", fontSize: 13 },
});
