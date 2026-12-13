import { Pressable, StyleSheet } from 'react-native';
import { SparkIcon } from '../ui/icons';
import { color } from '../ui/theme';

/** A small sparkle that opens the Ask sheet. Render it only when `useHelperEnabled()` is true. */
export function AskButton({ onPress, testID, tint = color.pink }: { onPress: () => void; testID: string; tint?: string }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Ask the helper to do something in the app"
    >
      <SparkIcon color={tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: color.pressed },
});
