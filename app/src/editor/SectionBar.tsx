import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { spring, timing } from '../ui/motion';
import { ChevronDownIcon, PlusIcon, RepeatIcon } from '../ui/icons';
import { COLUMN, color } from '../ui/theme';
import type { BarAction } from './sections';

/** The buttons glide to their new widths when the Hide key arrives or leaves. */
const glide = LinearTransition.springify().stiffness(spring.glide.stiffness).damping(spring.glide.damping).mass(spring.glide.mass);

interface Props {
  onAdd: (action: BarAction) => void;
  chorusLabel: string;
  /** Given while the keyboard is up: a key at the end of the bar puts it away. */
  onHideKeyboard?: () => void;
}

/**
 * The dark bar of Lyrics mode (prototype `barHTML`, `.bar`, `.bb`): add a
 * verse, repeat the chorus, add a bridge. While the keyboard is up it also has
 * a key that puts it away, under the thumb, just above the keyboard.
 */
export function SectionBar({ onAdd, chorusLabel, onHideKeyboard }: Props) {
  return (
    <View style={styles.bar} testID="section-bar">
      <BarButton action="verse" label="Add verse" text="Verse" bg={color.verseBg} ink={color.verseInk} onAdd={onAdd} />
      <BarButton action="chorus" label={chorusLabel} text="Chorus" bg={color.chorusBg} ink={color.chorusInk} onAdd={onAdd} grow={1.35} repeat />
      <BarButton action="bridge" label="Add bridge" text="Bridge" bg={color.bridgeBg} ink={color.bridgeInk} onAdd={onAdd} />
      {onHideKeyboard ? (
        <Animated.View
          style={styles.hideSlot}
          entering={ZoomIn.duration(timing.quick.duration)}
          exiting={FadeOut.duration(timing.quick.duration)}
          layout={glide}
        >
          <Pressable
            style={({ pressed }) => [styles.hide, pressed && styles.pressed]}
            onPress={onHideKeyboard}
            testID="hide-keyboard"
            accessibilityRole="button"
            accessibilityLabel="Hide keyboard"
          >
            <ChevronDownIcon color={color.darkText} />
          </Pressable>
        </Animated.View>
      ) : null}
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
    <Animated.View style={{ flex: grow }} layout={glide}>
      <Pressable
        style={({ pressed }) => [styles.button, { backgroundColor: bg }, pressed && styles.pressed]}
        onPress={() => onAdd(action)}
        testID={`add-${action}`}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {repeat ? <RepeatIcon color={ink} /> : <PlusIcon color={ink} />}
        <Text style={[styles.text, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {text}
        </Text>
      </Pressable>
    </Animated.View>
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
  hideSlot: { width: 46 },
  button: { height: 46, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  hide: { width: 46, height: 46, borderRadius: 16, backgroundColor: color.darkButton, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  text: { fontSize: 15, fontWeight: '800' },
});
