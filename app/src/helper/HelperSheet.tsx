import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../ui/Sheet';
import { color } from '../ui/theme';

/** The helper's sheet. The song chat (#63) replaces its content. */
export function HelperSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Sheet inline visible={open} onClose={onClose} maxHeight={0.6} closeLabel="Close helper" style={styles.sheet}>
      <View testID="helper-sheet" style={[styles.inner, { paddingBottom: 24 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Helper
          </Text>
          <Pressable style={({ pressed }) => [styles.close, pressed && styles.closePressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="helper-close" hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
        <Text style={styles.text}>The song chat comes next.</Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.page, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: color.border },
  inner: { paddingTop: 8, paddingHorizontal: 16 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '800', color: color.ink },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  closePressed: { backgroundColor: color.pressed },
  closeText: { fontSize: 18, fontWeight: '700', color: color.ink },
  text: { marginTop: 8, fontSize: 16, lineHeight: 22, color: color.muted },
});
