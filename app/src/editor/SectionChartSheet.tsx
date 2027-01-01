import type { ID, Section, Song } from '@verses-and-vinyl/domain';
import { PLAY_NOTE_MAX, formatTime } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { TextStyle } from 'react-native';
import { runSongAction } from '../store/actions';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { color } from '../ui/theme';
import { stepKey } from './history';
import { CHART_COPY, barBoxes, barsProblem, barsText, chartAt, needsWideBox, startFromText } from './sectionChart';

/** The chords in the boxes grow with the text size of the device up to this, and four boxes need this width at normal size. */
const MAP_TEXT_SCALE = 1.2;
const FOUR_BOXES_WIDTH = 270;
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

interface Props {
  song: Song;
  /** The part whose bars are open, or null. */
  occurrenceId: ID | null;
  onChange: (edit: (latest: Song) => Song, key: string) => void;
  onClose: () => void;
}

/** The bar map of one part (#264): its bars as text, when it starts, and a note for the player. Each valid change is saved as it is typed. */
export function SectionChartSheet({ song, occurrenceId, onChange, onClose }: Props) {
  // The last part stays drawn while the sheet closes.
  const [shown, setShown] = useState<ID | null>(null);
  const [bars, setBars] = useState('');
  const [start, setStart] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (!!occurrenceId !== wasOpen) setWasOpen(!!occurrenceId);
  if (occurrenceId && (!wasOpen || occurrenceId !== shown)) {
    const at = chartAt(song, occurrenceId);
    setShown(occurrenceId);
    setBars(at ? barsText(at.section) : '');
    setStart(at?.startsAt === undefined ? '' : formatTime(at.startsAt));
  }
  const at = chartAt(song, shown);
  const section = at?.section;
  const problem = barsProblem(bars, song.meter);
  const badTime = startFromText(start) === undefined;
  return (
    <Sheet visible={!!occurrenceId} onClose={onClose} avoidKeyboard closeLabel="Close bars" scrimTestID="chart-backdrop" style={styles.sheet}>
      <SheetScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled" testID="chart-sheet">
        <Text style={styles.heading} accessibilityRole="header">
          {section?.name ?? CHART_COPY.bars}
        </Text>
        <Text style={styles.label}>{CHART_COPY.bars}</Text>
        <TextInput
          testID="chart-bars"
          style={styles.area}
          value={bars}
          onChangeText={(text) => {
            setBars(text);
            if (section && !barsProblem(text, song.meter)) onChange((s) => runSongAction(s, 'setBars', { sectionId: section.id, bars: text }), stepKey.bars(section.id));
          }}
          placeholder={CHART_COPY.barsPlaceholder}
          placeholderTextColor={color.faint}
          accessibilityLabel={CHART_COPY.bars}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={4000}
          multiline
          scrollEnabled
          textAlignVertical="top"
        />
        <Text style={[styles.hint, !!problem && styles.problem]} testID="chart-hint">
          {problem || CHART_COPY.barsHint}
        </Text>
        <Text style={styles.label}>{CHART_COPY.start}</Text>
        <TextField
          testID="chart-start"
          style={styles.input}
          value={start}
          onChangeText={(text) => {
            setStart(text);
            const seconds = startFromText(text);
            if (shown && seconds !== undefined) onChange((s) => runSongAction(s, 'setStartTime', { occurrenceId: shown, seconds }), stepKey.startTime(shown));
          }}
          placeholder={CHART_COPY.startPlaceholder}
          keyboardType="numbers-and-punctuation"
          maxLength={9}
          accessibilityLabel={CHART_COPY.start}
        />
        {badTime ? <Text style={[styles.hint, styles.problem]}>{CHART_COPY.badTime}</Text> : null}
        <Text style={styles.label}>{CHART_COPY.note}</Text>
        <TextField
          testID="chart-note"
          style={styles.input}
          value={section?.playNote ?? ''}
          onChangeText={(playNote) => section && onChange((s) => runSongAction(s, 'setBars', { sectionId: section.id, playNote }), stepKey.playNote(section.id))}
          placeholder={CHART_COPY.notePlaceholder}
          maxLength={PLAY_NOTE_MAX}
          accessibilityLabel={CHART_COPY.note}
        />
        <Pressable testID="chart-done" style={styles.done} onPress={onClose} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </SheetScrollView>
    </Sheet>
  );
}

/** The quiet "Bars" button in a section's header, in Chords mode. */
export function BarsButton({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.pill, pressed && styles.pressed]} onPress={onPress} hitSlop={{ top: 8, bottom: 8 }} accessibilityRole="button" accessibilityLabel={`Bars of ${name}`} testID="section-bars">
      <Text style={styles.pillText}>{CHART_COPY.bars}</Text>
    </Pressable>
  );
}

/** In Lyrics mode, a part with only bars has this in place of an empty line. */
export function AddWordsButton({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.addWords, pressed && styles.pressed]} onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Add words to ${name}`} testID="add-words">
      <Text style={styles.pillText}>+ Add words</Text>
    </Pressable>
  );
}

/** A section's bar map over its words: one box for each bar, four on a line, or two on a small phone or with large text. Dots under a chord count its beats when a bar has more than one chord. A tap opens the sheet. */
export function BarMap({ section, meter, line, onPress }: { section: Section; meter?: string; line: string; onPress: () => void }) {
  const rows = barBoxes(section, meter);
  const [width, setWidth] = useState(0);
  const scale = Math.min(useWindowDimensions().fontScale, MAP_TEXT_SCALE);
  const four = !width || width / scale >= FOUR_BOXES_WIDTH;
  return (
    <Pressable style={({ pressed }) => [styles.map, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Bars of ${section.name}. ${line} ${barsText(section)}`} testID="bar-map">
      {line ? <Text style={styles.mapLine}>{line}</Text> : null}
      {rows.map((row, r) => (
        <View key={r} style={styles.mapRow} testID="bar-row">
          {row.repeat ? <Text style={styles.repeat}>{`Play ${row.repeat} times`}</Text> : null}
          <View style={styles.boxes} onLayout={r ? undefined : (e) => setWidth(e.nativeEvent.layout.width)}>
            {row.bars.map((bar, b) => (
              <View key={b} style={[styles.slot, (!four || needsWideBox(bar)) && styles.half, !four && bar.length > 2 && styles.full]}>
                <View style={styles.box} testID="bar-box">
                  {bar.map((c, i) => (
                    <View key={i} style={{ flexGrow: c.beats, flexShrink: 1 }}>
                      <Text style={[styles.chord, bar.length > 1 && styles.chordSmall]} numberOfLines={1} maxFontSizeMultiplier={MAP_TEXT_SCALE}>
                        {c.symbol}
                      </Text>
                      {bar.length > 1 ? (
                        <Text style={styles.beats} numberOfLines={1} maxFontSizeMultiplier={MAP_TEXT_SCALE}>
                          {c.beats > 4 ? c.beats : '•'.repeat(c.beats)}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Pressable>
  );
}

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.page, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: color.border },
  inner: { padding: 18, paddingBottom: 28 },
  heading: { fontSize: 22, fontWeight: '800', color: color.ink, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '700', color: color.muted, marginTop: 12, marginBottom: 6 },
  area: { ...noOutline, height: 128, borderRadius: 14, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, paddingHorizontal: 12, paddingVertical: 10, fontFamily: MONO, fontSize: 14, lineHeight: 21, color: color.ink },
  hint: { marginTop: 6, fontSize: 13, lineHeight: 18, color: color.muted },
  problem: { color: color.danger, fontWeight: '700' },
  input: { paddingHorizontal: 12 },
  done: { minHeight: 48, marginTop: 18, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: color.pink },
  doneText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  pill: { marginLeft: 'auto', minHeight: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: color.border },
  pillText: { fontSize: 13, fontWeight: '700', color: color.muted },
  addWords: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999 },
  pressed: { backgroundColor: color.pressed },
  map: { marginBottom: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: color.chip },
  mapLine: { fontSize: 12, lineHeight: 17, fontWeight: '700', color: color.muted, marginBottom: 4 },
  mapRow: { maxWidth: 520 },
  boxes: { flexDirection: 'row', flexWrap: 'wrap' },
  slot: { width: '25%', padding: 2 },
  half: { width: '50%' },
  full: { width: '100%' },
  box: { flexGrow: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', columnGap: 3, paddingHorizontal: 4, borderRadius: 8, borderWidth: 1, borderColor: color.border, backgroundColor: color.card },
  chord: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: color.ink },
  chordSmall: { fontSize: 12, lineHeight: 16 },
  beats: { fontSize: 9, lineHeight: 11, color: color.muted },
  repeat: { marginTop: 4, marginLeft: 4, fontSize: 12, lineHeight: 17, fontWeight: '700', color: color.ink },
});
