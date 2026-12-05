import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color } from '../ui/theme';
import type { ChordMode } from './ChordLine';

interface Props {
  mode: ChordMode;
  onChange: (mode: ChordMode) => void;
}

const SEGMENTS: { mode: ChordMode; label: string; testID: string; active: string }[] = [
  { mode: 'lyrics', label: 'Lyrics', testID: 'mode-lyrics', active: color.lyricsThumb },
  { mode: 'chords', label: 'Chords', testID: 'mode-chords', active: color.pink },
];

/** The Lyrics / Chords switch under the title (prototype `seg`; the Sound segment is parked). */
export function ModeSwitch({ mode, onChange }: Props) {
  return (
    <View style={styles.seg} accessibilityRole="tablist">
      {SEGMENTS.map((s) => {
        const on = s.mode === mode;
        return (
          <Pressable
            key={s.mode}
            style={[styles.button, on && { backgroundColor: s.active }]}
            onPress={() => onChange(s.mode)}
            testID={s.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            // react-native-web doesn't turn accessibilityState into aria-selected.
            aria-selected={on}
          >
            <Text style={[styles.text, on && styles.textOn]}>{s.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: color.segTrack, borderRadius: 999, padding: 4, height: 50, marginTop: 12 },
  button: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, fontWeight: '800', color: color.segInk },
  textOn: { color: '#fff' },
});
