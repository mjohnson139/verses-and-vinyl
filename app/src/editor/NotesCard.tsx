import { scaleNotes } from '@verses-and-vinyl/domain';
import type { ScaleNote } from '@verses-and-vinyl/domain';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SCALE_STEP } from '../music/noteSound';
import { useNotePlayer } from '../music/useNotePlayer';
import { haptic } from '../ui/haptics';
import { cardShadow, color, line, radius } from '../ui/theme';
import { barAt, createPadLight } from './notePad';

const PAD_HEIGHT = 128;
/** The lowest note's bar; each one after it is a step taller, so up on the pad is up in pitch. */
const LOW_BAR = 72;
const OCTAVES = { '-1': 'One octave lower', 0: 'Middle octave', 1: 'One octave higher' } as const;
type Octave = -1 | 0 | 1;

const spoken = (name: string) => name.replace('#', ' sharp').replace(/b$/, ' flat');

/**
 * The Notes card on the Sound tab (#256): the notes of the song's key, low to high. A tap plays one, a slide plays
 * each note it crosses, and "Play scale" plays them all. It never changes the song.
 */
export function NotesCard({ songKey }: { songKey: string | undefined }) {
  const player = useNotePlayer();
  const [octave, setOctave] = useState<Octave>(0);
  const [lit, setLit] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const key = scaleNotes(songKey) ? songKey! : 'C major';
  const notes = useMemo<ScaleNote[]>(() => scaleNotes(key)!.map((n) => ({ ...n, midi: n.midi + 12 * octave })), [key, octave]);

  useEffect(() => player.prepare(notes.map((n) => n.midi)), [player, notes]);

  const [light] = useState(() => createPadLight(setLit));
  useEffect(() => light.dispose, [light]);

  const strike = (index: number) => {
    if (light.held() === null) player.stopScale();
    light.press(index);
    haptic.tick();
    player.note(notes[index]!.midi);
  };
  const tapNote = (index: number) => {
    strike(index);
    light.lift();
  };
  const playScale = () => {
    setOctave(0);
    player.scale(key);
    light.run(notes.length, SCALE_STEP * 1000);
  };

  // The note sounds as the finger lands, before it is known to be a tap, a slide or a scroll. Only a sideways move
  // is a slide; an up or down move goes to the page, which scrolls.
  const slide = Gesture.Pan()
    .runOnJS(true)
    .maxPointers(1)
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onBegin((e) => {
      const index = barAt(e.x, width, notes.length);
      if (index !== null) strike(index);
    })
    .onUpdate((e) => {
      const index = barAt(e.x, width, notes.length);
      if (index !== null && index !== light.held()) strike(index);
    })
    .onFinalize(() => light.lift());

  const step = (by: -1 | 1) => {
    light.off();
    setOctave((o) => Math.max(-1, Math.min(1, o + by)) as Octave);
  };
  const octaveButton = (label: string, by: -1 | 1, testID: string) => {
    const off = octave === by;
    return (
      <Pressable
        testID={testID}
        style={({ pressed }) => [styles.button, styles.alt, off && styles.off, pressed && styles.pressed]}
        onPress={() => step(by)}
        disabled={off}
        accessibilityRole="button"
        accessibilityState={{ disabled: off }}
        accessibilityHint="Moves the notes one octave"
      >
        <Text style={[styles.buttonText, styles.altText, off && styles.offText]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.sec} testID="notes-card">
      <View style={styles.sechd}>
        <Text style={styles.stag}>Notes</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.top}>
          <View style={styles.names}>
            <Text style={styles.keyName} testID="notes-key">
              {key}
            </Text>
            <Text style={styles.octave} testID="notes-octave">
              {OCTAVES[octave]}
            </Text>
          </View>
          <Pressable testID="notes-scale" style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={playScale} accessibilityRole="button">
            <Text style={styles.buttonText}>Play scale</Text>
          </Pressable>
        </View>
        <GestureDetector gesture={slide}>
          <View style={styles.pad} testID="notes-pad" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {notes.map((n, i) => {
              const home = i === 0 || i === notes.length - 1;
              const on = lit === i;
              return (
                <View
                  key={i}
                  testID={`note-${i}`}
                  style={styles.slot}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={spoken(n.name)}
                  accessibilityState={{ selected: on }}
                  accessibilityActions={[{ name: 'activate' }]}
                  onAccessibilityAction={() => tapNote(i)}
                >
                  <View style={[styles.bar, { height: LOW_BAR + ((PAD_HEIGHT - LOW_BAR) * i) / (notes.length - 1) }, home && styles.home, on && styles.lit]}>
                    <Text style={[styles.note, home && styles.homeText, on && styles.litText]} maxFontSizeMultiplier={1.2}>
                      {n.name}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </GestureDetector>
        <View style={styles.buttons}>
          {octaveButton('Lower', -1, 'notes-lower')}
          {octaveButton('Higher', 1, 'notes-higher')}
        </View>
        <Text style={styles.hint} testID="notes-hint">
          {key === songKey ? 'Tap a note, or slide across the notes to go up and down.' : 'This song has no key, so these are the notes of C major. Tap a note, or slide across the notes.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', gap: 8, marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  stag: {
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.tag,
    overflow: 'hidden',
    transform: [{ rotate: '-2deg' }],
    backgroundColor: color.otherBg,
    color: color.ink,
  },
  card: { backgroundColor: color.card, borderWidth: line.width, borderColor: line.color, borderRadius: radius.card, padding: 14, ...cardShadow },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  names: { flex: 1 },
  keyName: { fontSize: 17, fontWeight: '800', color: color.ink },
  octave: { fontSize: 13, fontWeight: '600', color: color.muted, marginTop: 2 },
  // No gaps between the slots: a slide never falls between two notes. The room is inside each slot.
  pad: { flexDirection: 'row', alignItems: 'flex-end', height: PAD_HEIGHT, marginHorizontal: -2, marginBottom: 12 },
  slot: { flex: 1, height: PAD_HEIGHT, justifyContent: 'flex-end', paddingHorizontal: 2 },
  bar: { borderRadius: 10, backgroundColor: color.verseBg, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 10 },
  home: { backgroundColor: color.chorusBg },
  lit: { backgroundColor: color.pink },
  note: { fontSize: 15, fontWeight: '800', color: color.verseInk },
  homeText: { color: color.chorusInk },
  litText: { color: color.onAccent },
  buttons: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  button: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 14, fontWeight: '800', color: color.onAccent },
  alt: { flex: 1, backgroundColor: color.verseBg },
  altText: { color: color.verseInk },
  off: { backgroundColor: color.disabled },
  offText: { color: color.muted },
  pressed: { opacity: 0.7 },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
});
