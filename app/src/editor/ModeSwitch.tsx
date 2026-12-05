import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { spring } from '../ui/motion';
import { color } from '../ui/theme';
import type { ChordMode } from './ChordLine';

interface Props {
  mode: ChordMode;
  onChange: (mode: ChordMode) => void;
}

const SEGMENTS: { mode: ChordMode; label: string; testID: string }[] = [
  { mode: 'lyrics', label: 'Lyrics', testID: 'mode-lyrics' },
  { mode: 'chords', label: 'Chords', testID: 'mode-chords' },
];

const PAD = 4;

/** The Lyrics / Chords switch under the title (prototype `seg`; the Sound segment is parked). One thumb slides between the labels. */
export function ModeSwitch({ mode, onChange }: Props) {
  const [trackWidth, setTrackWidth] = useState(0);
  // 0 on Lyrics, 1 on Chords. Starts where the mode is, so nothing animates on first render.
  const progress = useSharedValue(mode === 'chords' ? 1 : 0);
  useEffect(() => {
    progress.set(withSpring(mode === 'chords' ? 1 : 0, spring.glide));
  }, [mode, progress]);

  const thumbWidth = Math.max(0, (trackWidth - PAD * 2) / 2);
  const thumbStyle = useAnimatedStyle(() => ({
    width: thumbWidth,
    transform: [{ translateX: progress.get() * thumbWidth }],
    backgroundColor: interpolateColor(progress.get(), [0, 1], [color.lyricsThumb, color.pink]),
  }));
  const lyricsInk = useAnimatedStyle(() => ({ color: interpolateColor(progress.get(), [0, 1], ['#fff', color.segInk]) }));
  const chordsInk = useAnimatedStyle(() => ({ color: interpolateColor(progress.get(), [0, 1], [color.segInk, '#fff']) }));
  const inks = { lyrics: lyricsInk, chords: chordsInk };

  return (
    <View style={styles.seg} accessibilityRole="tablist" onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.thumb, thumbStyle]} pointerEvents="none" />
      {SEGMENTS.map((s) => (
        <Pressable
          key={s.mode}
          style={styles.button}
          onPress={() => onChange(s.mode)}
          testID={s.testID}
          accessibilityRole="tab"
          accessibilityState={{ selected: s.mode === mode }}
          // react-native-web doesn't turn accessibilityState into aria-selected.
          aria-selected={s.mode === mode}
        >
          <Animated.Text style={[styles.text, inks[s.mode]]}>{s.label}</Animated.Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: color.segTrack, borderRadius: 999, padding: PAD, height: 50, marginTop: 12 },
  thumb: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 999 },
  button: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, fontWeight: '800' },
});
