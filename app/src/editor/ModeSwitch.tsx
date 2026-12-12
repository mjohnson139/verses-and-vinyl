import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { NoteIcon, PenIcon, SparkIcon } from '../ui/icons';
import { spring } from '../ui/motion';
import { color } from '../ui/theme';

/** The editor's three tabs (prototype `S.mode`). */
export type EditorMode = 'lyrics' | 'chords' | 'sound';

interface Props {
  mode: EditorMode;
  onChange: (mode: EditorMode) => void;
}

type Icon = (p: { color: string; size?: number }) => ReactNode;

const SEGMENTS: { mode: EditorMode; label: string; testID: string; Icon: Icon; iconSize: number }[] = [
  { mode: 'lyrics', label: 'Lyrics', testID: 'mode-lyrics', Icon: PenIcon, iconSize: 18 },
  { mode: 'chords', label: 'Chords', testID: 'mode-chords', Icon: NoteIcon, iconSize: 18 },
  { mode: 'sound', label: 'Sound', testID: 'mode-sound', Icon: SparkIcon, iconSize: 16 },
];

/** The thumb's colour on each tab (prototype `.thumb`, `.seg.chords`, `.seg.sound`). */
const THUMB = [color.lyricsThumb, color.pink, color.ink];

const PAD = 4;
const indexOf = (mode: EditorMode) => SEGMENTS.findIndex((s) => s.mode === mode);

/** The Lyrics / Chords / Sound switch under the title (prototype `seg`). One thumb slides between the labels. */
export function ModeSwitch({ mode, onChange }: Props) {
  const [trackWidth, setTrackWidth] = useState(0);
  // 0 on Lyrics, 1 on Chords, 2 on Sound. Starts where the mode is, so nothing animates on first render.
  const progress = useSharedValue(indexOf(mode));
  useEffect(() => {
    progress.set(withSpring(indexOf(mode), spring.glide));
  }, [mode, progress]);

  const thumbWidth = Math.max(0, (trackWidth - PAD * 2) / SEGMENTS.length);
  const thumbStyle = useAnimatedStyle(() => ({
    width: thumbWidth,
    transform: [{ translateX: progress.get() * thumbWidth }],
    backgroundColor: interpolateColor(progress.get(), [0, 1, 2], THUMB),
  }));

  return (
    <View style={styles.seg} accessibilityRole="tablist" onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.thumb, thumbStyle]} pointerEvents="none" />
      {SEGMENTS.map((s, i) => (
        <Pressable
          key={s.mode}
          style={styles.button}
          onPress={() => onChange(s.mode)}
          testID={s.testID}
          accessibilityRole="tab"
          accessibilityLabel={s.label}
          accessibilityState={{ selected: s.mode === mode }}
          // react-native-web doesn't turn accessibilityState into aria-selected.
          aria-selected={s.mode === mode}
        >
          <Segment progress={progress} index={i} label={s.label} Icon={s.Icon} iconSize={s.iconSize} />
        </Pressable>
      ))}
    </View>
  );
}

/** One tab's icon and label: white on the thumb, ink off it. The icon is drawn twice and cross-fades. */
function Segment({ progress, index, label, Icon, iconSize }: { progress: SharedValue<number>; index: number; label: string; Icon: Icon; iconSize: number }) {
  // Each style reads the progress itself: Reanimated tracks the shared values a style's own closure uses.
  const ink = useAnimatedStyle(() => ({
    color: interpolateColor(Math.min(1, Math.abs(progress.get() - index)), [0, 1], ['#FFFFFF', color.segInk]),
  }));
  const on = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.abs(progress.get() - index)) }));
  const off = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(progress.get() - index)) }));
  return (
    <View style={styles.inner}>
      <View style={{ width: iconSize, height: iconSize }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[StyleSheet.absoluteFill, off]}>
          <Icon color={color.segInk} size={iconSize} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, on]}>
          <Icon color="#FFFFFF" size={iconSize} />
        </Animated.View>
      </View>
      <Animated.Text style={[styles.text, ink]}>{label}</Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: color.segTrack, borderRadius: 999, padding: PAD, height: 50, marginTop: 12 },
  // A small hard shadow under the thumb (prototype `.thumb` box-shadow 0 3px 0 rgba(42,20,56,.2)).
  thumb: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    bottom: PAD,
    borderRadius: 999,
    shadowColor: color.ink,
    shadowOpacity: 0.2,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  button: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  text: { fontSize: 16, fontWeight: '800' },
});
