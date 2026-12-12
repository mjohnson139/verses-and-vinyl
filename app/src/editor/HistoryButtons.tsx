import { Pressable, StyleSheet, View } from 'react-native';
import { color } from '../ui/theme';

interface Props {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** What is undone, for the labels and test ids: My Songs says "Undo delete" (both can be on screen on a tablet). */
  what?: string;
}

/** The Undo and Redo buttons in the editor header and on My Songs (prototype `shellHTML`, `.ib`), faded when there is nothing to undo or redo. */
export function HistoryButtons({ canUndo, canRedo, onUndo, onRedo, what }: Props) {
  const suffix = what ? ` ${what}` : '';
  const id = what ? `-${what}` : '';
  return (
    <View style={styles.row}>
      <IconButton label={`Undo${suffix}`} testID={`undo${id}`} enabled={canUndo} onPress={onUndo} />
      <IconButton label={`Redo${suffix}`} testID={`redo${id}`} enabled={canRedo} onPress={onRedo} mirrored />
    </View>
  );
}

function IconButton({ label, testID, enabled, onPress, mirrored }: { label: string; testID: string; enabled: boolean; onPress: () => void; mirrored?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed, !enabled && styles.disabled]}
      onPress={onPress}
      disabled={!enabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
    >
      <View style={[styles.icon, mirrored && styles.mirrored]}>
        <View style={styles.head} />
        <View style={styles.shaft} />
        <View style={styles.hook} />
      </View>
    </Pressable>
  );
}

/*
 * The prototype's undo icon, drawn with views (the app has no SVG): a 24-unit
 * box drawn at 21 px with a 2 px stroke. An arrowhead pointing left at (4, 9),
 * a shaft to (11, 9), and a hook that turns down through a 5.5-unit radius and
 * comes back to (11, 20). Redo is the same icon mirrored.
 */
const SIZE = 21;
const u = SIZE / 24;
const STROKE = 2;
const HEAD = 5 * Math.SQRT2 * u;

const styles = StyleSheet.create({
  // The prototype's `.row` reaches 10 px past the header padding on the right.
  row: { flexDirection: 'row', gap: 2, marginRight: -10 },
  button: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: color.pressed },
  disabled: { opacity: 0.35 },
  icon: { width: SIZE, height: SIZE },
  mirrored: { transform: [{ scaleX: -1 }] },
  // A square turned 45° with two sides drawn makes the "<" of the arrowhead.
  head: {
    position: 'absolute',
    left: 9 * u - HEAD / 2,
    top: 9 * u - HEAD / 2,
    width: HEAD,
    height: HEAD,
    borderLeftWidth: STROKE,
    borderBottomWidth: STROKE,
    borderColor: color.ink,
    transform: [{ rotate: '45deg' }],
  },
  shaft: { position: 'absolute', left: 4 * u, top: 9 * u - STROKE / 2, width: 7 * u, height: STROKE, backgroundColor: color.ink },
  hook: {
    position: 'absolute',
    left: 11 * u,
    top: 9 * u - STROKE / 2,
    width: 9 * u + STROKE / 2,
    height: 11 * u + STROKE,
    borderTopWidth: STROKE,
    borderRightWidth: STROKE,
    borderBottomWidth: STROKE,
    borderColor: color.ink,
    borderTopRightRadius: 5.5 * u + STROKE / 2,
    borderBottomRightRadius: 5.5 * u + STROKE / 2,
  },
});
