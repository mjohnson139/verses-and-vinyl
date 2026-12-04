import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlusIcon, RepeatIcon } from '../ui/icons';
import { COLUMN, color } from '../ui/theme';
import type { BarAction } from './sections';

interface Props {
  onAdd: (action: BarAction) => void;
  chorusLabel: string;
}

/** The dark bar of Lyrics mode (prototype `barHTML`, `.bar`, `.bb`): add a verse, repeat the chorus, add a bridge. */
export function SectionBar({ onAdd, chorusLabel }: Props) {
  return (
    <View style={styles.bar} testID="section-bar">
      <BarButton action="verse" label="Add verse" text="Verse" bg={color.verseBg} ink={color.verseInk} onAdd={onAdd} />
      <BarButton action="chorus" label={chorusLabel} text="Chorus" bg={color.chorusBg} ink={color.chorusInk} onAdd={onAdd} grow={1.35} repeat />
      <BarButton action="bridge" label="Add bridge" text="Bridge" bg={color.bridgeBg} ink={color.bridgeInk} onAdd={onAdd} />
    </View>
  );
}

interface ButtonProps {
  action: BarAction;
  label: string;
  text: string;
  bg: string;
  ink: string;
  onAdd: (action: BarAction) => void;
  grow?: number;
  repeat?: boolean;
}

function BarButton({ action, label, text, bg, ink, onAdd, grow = 1, repeat }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, { backgroundColor: bg, flex: grow }, pressed && styles.pressed]}
      onPress={() => onAdd(action)}
      testID={`add-${action}`}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {repeat ? <RepeatIcon color={ink} /> : <PlusIcon color={ink} />}
      <Text style={[styles.text, { color: ink }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 6,
    width: '100%',
    maxWidth: COLUMN,
    alignSelf: 'center',
    backgroundColor: color.ink,
    padding: 7,
    borderRadius: 22,
    shadowColor: color.ink,
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  button: { height: 46, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pressed: { opacity: 0.7 },
  text: { fontSize: 15, fontWeight: '800' },
});
