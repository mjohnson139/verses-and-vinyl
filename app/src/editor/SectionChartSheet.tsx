import type { ID, Section, Song } from '@verses-and-vinyl/domain';
import { PLAY_NOTE_MAX, formatTime } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { runSongAction } from '../store/actions';
import { Sheet, SheetGrab, SheetScrollView } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { color } from '../ui/theme';
import { stepKey } from './history';
import { ChordPill } from './ChordLine';
import { CHART_COPY, barsProblem, barsText, chartAt, showsBarChords, startFromText } from './sectionChart';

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
      <SheetGrab />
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

/** The chords of a part's bars, in order, as the same tags that sit over words. Each row of bars starts a new line. A tap opens the sheet. */
export function BarChords({ section, note, bold, onPress }: { section: Section; note: string; bold: boolean; onPress: () => void }) {
  const rows = showsBarChords(section) ? (section.bars ?? []) : [];
  return (
    <Pressable style={({ pressed }) => [styles.map, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Bars of ${section.name}. ${note} ${rows.length ? barsText(section) : ''}`} testID="bar-chords">
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {rows.map((row, r) => (
        <View key={r} style={styles.mapRow} testID="bar-row">
          {row.bars.flat().map((c, i) => (
            <ChordPill key={i} symbol={c.symbol} bold={bold} />
          ))}
          {row.repeat ? <Text style={styles.note}>{`×${row.repeat}`}</Text> : null}
        </View>
      ))}
    </Pressable>
  );
}

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.page, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: color.border },
  inner: { padding: 18, paddingTop: 4, paddingBottom: 28 },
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
  map: { marginBottom: 4, paddingVertical: 4, borderRadius: 12, gap: 10 },
  mapRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 8 },
  note: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: color.muted },
});
