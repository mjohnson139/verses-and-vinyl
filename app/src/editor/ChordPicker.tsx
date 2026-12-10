import { keyChords } from '@verses-and-vinyl/domain';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { Popover } from '../ui/Popover';
import type { Rect } from '../ui/popoverLayout';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { spring } from '../ui/motion';
import { color } from '../ui/theme';
import { QUALITIES, ROOTS, letterContext, pickerChordsLabel } from './chordMode';

type Context = ReturnType<typeof letterContext>;

export interface Point {
  x: number;
  y: number;
}

const pressPoint = (e: GestureResponderEvent): Point | undefined => {
  const { pageX, pageY } = e.nativeEvent;
  return typeof pageX === 'number' && typeof pageY === 'number' ? { x: pageX, y: pageY } : undefined;
};

/** What the picker is open for. */
export interface PickerOpen {
  /** Changes for each letter it opens on: the root and ending start empty again (prototype `tapChar`). */
  key: string;
  /** "Swap chord" when swapping, else "Drop a chord". */
  swapping: boolean;
  context: Context;
}

interface Props {
  /** Open for a letter, or null when closed. Closing plays out with the last letter's content. */
  open: PickerOpen | null;
  /** "In this song" (`usedChords`). */
  used: readonly string[];
  songKey: string | undefined;
  /** The chords the helper made for this line ("Helper ideas"), or none. */
  ideas?: readonly string[];
  /** The tapped letter's box in window coordinates, with the room above it where the chord lands. */
  anchor: Rect | null;
  /** `from`: where the finger pressed, in window coordinates, so the chord can fly from there to its letter. */
  onPlace: (symbol: string, from?: Point) => void;
  onClose: () => void;
}

/** "on <word with the letter marked>" or "at the end of the line" (prototype `ctxHTML`). */
export function LetterContext({ context, dark }: { context: Context; dark?: boolean }) {
  if (context.isEnd) return <Text>at the end of the line</Text>;
  return (
    <Text>
      {'on '}
      <Text style={[styles.word, dark && styles.wordDark]}>
        {context.before}
        <Text style={dark ? styles.markDark : styles.mark}>{context.ch}</Text>
        {context.after}
      </Text>
    </Text>
  );
}

/**
 * The chord picker: a popover at the tapped letter, its arrow on the place
 * the chord will go. Pick from the chords already in the song or the key's
 * chords; "Build your own" opens a root plus an ending in the same popover.
 * The root, the ending and Build your own start closed again for each letter
 * (prototype `tapChar` resets `root` and `qual`).
 */
export function ChordPicker({ open, anchor, used, songKey, ideas = [], onPlace, onClose }: Props) {
  const [root, setRoot] = useState<string | null>(null);
  const [quality, setQuality] = useState('');
  const [building, setBuilding] = useState(false);
  // The last letter it was open for, so closing can play out with its content.
  const [last, setLast] = useState<PickerOpen | null>(open);
  if (open && open !== last) {
    if (open.key !== last?.key) {
      setRoot(null);
      setQuality('');
      setBuilding(false);
    }
    setLast(open);
  }
  const shown = open ?? last;
  // 0 the chords, 1 Build your own: the track slides on a glide.
  const pageWidth = useSharedValue(0);
  const page = useSharedValue(0);
  useEffect(() => {
    page.set(withSpring(building ? 1 : 0, spring.glide));
  }, [building, page]);
  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -page.get() * pageWidth.get() }] }));
  const built = root ? root + quality : '';
  const chip = (symbol: string, hot?: boolean, idea?: boolean) => (
    <Pressable
      key={symbol}
      style={({ pressed }) => [styles.chip, hot && styles.chipHot, idea && styles.chipIdea, !hot && !idea && styles.gridChip, pressed && styles.pressed]}
      onPress={(e) => onPlace(symbol, pressPoint(e))}
      testID={idea ? 'helper-idea' : 'chord-chip'}
      accessibilityRole="button"
      accessibilityLabel={symbol}
    >
      {/* Six to a row leaves a phone about 46 pt: "Cadd9" shrinks a little rather than wrap. */}
      <Text style={[styles.chipText, hot && styles.chipTextHot]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {symbol}
      </Text>
    </Pressable>
  );
  const mini = (label: string, on: boolean, press: () => void, testID: string) => (
    <Pressable key={label} style={({ pressed }) => [styles.mini, on && styles.miniOn, pressed && styles.pressed]} onPress={press} testID={testID} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[styles.miniText, on && styles.miniTextOn]}>{label}</Text>
    </Pressable>
  );
  return (
    <Popover anchor={open && anchor ? anchor : null} onClose={onClose} background="#fff" testID="chord-picker" accessibilityLabel="Chord picker" keyboardShouldPersistTaps="handled">
      {shown ? (
        <View style={styles.inner}>
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text style={styles.title} accessibilityRole="header">
                {shown.swapping ? 'Swap chord' : 'Drop a chord'}
              </Text>
              <Text style={styles.context} numberOfLines={1}>
                <LetterContext context={shown.context} />
              </Text>
            </View>
            <Pressable style={styles.close} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close chord picker" testID="picker-close">
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          {/* Two pages side by side: the chords, and Build your own. The second slides in over the first, so the
              popover keeps its size. */}
          <View style={styles.pages} onLayout={(e) => pageWidth.set(e.nativeEvent.layout.width)}>
            <Animated.View style={[styles.track, trackStyle]}>
              <View style={[styles.page, styles.pageGap]} pointerEvents={building ? 'none' : 'auto'} importantForAccessibility={building ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={building}>
                {ideas.length ? (
                  <View testID="helper-ideas">
                    <Text style={styles.label}>Helper ideas</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row}>
                      {ideas.map((s) => chip(s, false, true))}
                    </ScrollView>
                  </View>
                ) : null}
                {used.length ? (
                  <View>
                    <Text style={styles.label}>In this song</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row}>
                      {used.map((s) => chip(s, true))}
                    </ScrollView>
                  </View>
                ) : null}
                <View>
                  <Text style={styles.label}>{pickerChordsLabel(songKey)}</Text>
                  <View style={styles.grid}>{keyChords(songKey).map((s) => chip(s))}</View>
                </View>
                <Pressable style={({ pressed }) => [styles.build, pressed && styles.pressed]} onPress={() => setBuilding(true)} testID="picker-build" accessibilityRole="button">
                  <Text style={styles.buildText}>Build your own</Text>
                  <Text style={[styles.buildText, styles.buildGlyph]}>›</Text>
                </Pressable>
              </View>
              <View style={[styles.page, styles.pageGap]} pointerEvents={building ? 'auto' : 'none'} importantForAccessibility={building ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!building}>
                <Pressable style={({ pressed }) => [styles.back, pressed && styles.pressed]} onPress={() => setBuilding(false)} hitSlop={6} testID="picker-back" accessibilityRole="button" accessibilityLabel="Back to the chords">
                  <Text style={[styles.buildText, styles.buildGlyph]}>‹</Text>
                  <Text style={styles.label}>Build your own</Text>
                </Pressable>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.strip} contentContainerStyle={styles.row}>
                  {ROOTS.map((r) => mini(r, root === r, () => setRoot(r), 'picker-root'))}
                </ScrollView>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.strip} contentContainerStyle={styles.row}>
                  {QUALITIES.map(([q, label]) => mini(label, quality === q, () => setQuality(q), 'picker-quality'))}
                </ScrollView>
                <Pressable
                  style={({ pressed }) => [styles.place, !built && styles.placeOff, pressed && styles.pressed]}
                  disabled={!built}
                  onPress={(e) => onPlace(built, pressPoint(e))}
                  testID="picker-place"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !built }}
                >
                  <Text style={[styles.placeText, !built && styles.placeTextOff]}>{built ? `Place ${built}` : 'Pick a root note first'}</Text>
                </Pressable>
              </View>
            </Animated.View>
          </View>
        </View>
      ) : null}
    </Popover>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headText: { flex: 1 },
  title: { fontSize: 17, lineHeight: 20, fontWeight: '800', color: color.ink },
  context: { fontSize: 13, color: color.muted, marginTop: 2 },
  word: { fontWeight: '700', color: color.ink },
  wordDark: { color: '#fff' },
  mark: { backgroundColor: color.highlight, color: color.chorusInk },
  markDark: { backgroundColor: color.pink, color: '#fff' },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 14, fontWeight: '800', color: color.ink },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted, marginBottom: 5 },
  row: { gap: 6, paddingBottom: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 42, borderRadius: 13, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  // Six to a row: (100% - 5 gaps) / 6.
  gridChip: { flexBasis: '15%', flexGrow: 1, minWidth: 44 },
  chipHot: { backgroundColor: color.pink, minWidth: 52, paddingHorizontal: 12, shadowColor: color.pinkDeep, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  chipIdea: { minWidth: 52, paddingHorizontal: 12, backgroundColor: color.highlight },
  chipText: { fontSize: 15, fontWeight: '800', color: color.ink },
  chipTextHot: { color: '#fff' },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.85 },
  pages: { overflow: 'hidden' },
  track: { flexDirection: 'row', width: '200%' },
  page: { width: '50%' },
  pageGap: { gap: 10 },
  strip: { flexGrow: 0 },
  build: { height: 40, borderRadius: 13, borderWidth: 2, borderColor: color.chip, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 24 },
  buildText: { fontSize: 14, fontWeight: '800', color: color.ink },
  buildGlyph: { fontSize: 18 },
  mini: { height: 42, minWidth: 42, paddingHorizontal: 10, borderRadius: 12, backgroundColor: color.mini, alignItems: 'center', justifyContent: 'center' },
  miniOn: { backgroundColor: color.ink },
  miniText: { fontSize: 14, fontWeight: '700', color: color.ink },
  miniTextOn: { color: '#fff' },
  // At the foot of the page, level with Build your own on the first page.
  place: { height: 46, borderRadius: 14, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', marginTop: 'auto' },
  placeOff: { backgroundColor: color.disabled },
  placeText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  placeTextOff: { color: color.muted },
});
