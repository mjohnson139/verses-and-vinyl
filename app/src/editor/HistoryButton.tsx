import { Pressable, StyleSheet, View } from 'react-native';
import { color } from '../ui/theme';

/** The "Version history" button in the editor header: a small clock drawn from views, like the other header icons. */
export function HistoryButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      testID="history"
      accessibilityRole="button"
      accessibilityLabel="Version history"
    >
      <View style={styles.face}>
        <View style={styles.minute} />
        <View style={styles.hour} />
      </View>
    </Pressable>
  );
}

const SIZE = 20;
const STROKE = 2;

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: color.pressed },
  face: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: STROKE, borderColor: color.ink },
  // Hands meet at the centre: up to 12, then across to 3.
  minute: { position: 'absolute', left: SIZE / 2 - STROKE - STROKE / 2, top: 3, width: STROKE, height: 7, backgroundColor: color.ink },
  hour: { position: 'absolute', left: SIZE / 2 - STROKE - STROKE / 2, top: 8, width: 6, height: STROKE, backgroundColor: color.ink },
});
