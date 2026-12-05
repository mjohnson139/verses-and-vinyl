import { Pressable, StyleSheet, Text } from 'react-native';
import { LinkIcon } from '../ui/icons';
import { color } from '../ui/theme';
import { linkedLabel } from './sections';

interface Props {
  count: number;
  expanded: boolean;
  onPress: () => void;
}

/** The "Linked ×N" pill in a repeated section's header (prototype `.linkbtn`). */
export function LinkedBadge({ count, expanded, onPress }: Props) {
  return (
    <Pressable
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      onPress={onPress}
      hitSlop={4}
      testID="linked"
      accessibilityRole="button"
      accessibilityLabel={`Linked, ${count} copies`}
      accessibilityHint="Shows Make unique"
      accessibilityState={{ expanded }}
    >
      <LinkIcon color={color.chorusInk} />
      <Text style={styles.text}>{linkedLabel(count)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: color.linkedRing,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pressed: { opacity: 0.7 },
  text: { color: color.chorusInk, fontSize: 12, fontWeight: '700' },
});
