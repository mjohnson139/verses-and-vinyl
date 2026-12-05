import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color } from '../ui/theme';

interface Props {
  text: string;
  onMakeUnique: () => void;
}

/** The dark banner under a linked header, with "Make unique" (prototype `.info`, `.mu`). */
export function LinkedInfo({ text, onMakeUnique }: Props) {
  return (
    // The gap under the banner is inside the wrapper, so `Reveal` measures it with the banner.
    <View style={styles.gap}>
      <View style={styles.info} testID="linked-info" accessibilityLiveRegion="polite">
        <Text style={styles.text}>{text}</Text>
        <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={onMakeUnique} hitSlop={{ top: 2, bottom: 2 }} testID="make-unique" accessibilityRole="button">
          <Text style={styles.buttonText}>Make unique</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.ink, borderRadius: 16, padding: 8, paddingLeft: 14 },
  gap: { paddingBottom: 10 },
  text: { flex: 1, color: '#fff', fontSize: 13, lineHeight: 18 },
  button: { height: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: color.undo, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  buttonText: { color: color.ink, fontSize: 13, fontWeight: '800' },
});
