import { Pressable, StyleSheet } from 'react-native';
import { SparkIcon } from '../ui/icons';
import { color } from '../ui/theme';

/** The "Helper" button in the editor header. Render it only when `useHelperEnabled()` is true. */
export function HelperButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      testID="helper-button"
      accessibilityRole="button"
      accessibilityLabel="Song helper"
    >
      <SparkIcon color={color.pink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: color.pressed },
});
