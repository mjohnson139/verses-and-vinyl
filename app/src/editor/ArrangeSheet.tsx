import type { ID, Song } from '@verses-and-vinyl/domain';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDownIcon, ChevronUpIcon, DotsIcon, TrashIcon } from '../ui/icons';
import { duration, easing, spring } from '../ui/motion';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { color } from '../ui/theme';
import { ARRANGE_EMPTY, ARRANGE_HINT, ARRANGE_TITLE, arrangeButtonLabel, arrangeLabels, arrangeRows } from './arrange';
import type { ArrangeRow } from './arrange';
import { SECTION_TAG } from './sectionTag';

// The prototype's highlighted row (.arow.hi) and `.tag.sm` pill.
const HIGHLIGHT_BG = '#FFF5F9';
const TAG_INK = '#5E3B6E';
const TAG_BG = '#F7E4ED';

// The web build (tests only) has no layout or exit motion: its checks read positions the moment a row moves.
const { stiffness, damping, mass } = spring.glide;
const SLIDE = Platform.OS === 'web' ? undefined : LinearTransition.springify().stiffness(stiffness).damping(damping).mass(mass);
const LEAVE = Platform.OS === 'web' ? undefined : FadeOut.duration(duration.quick).easing(easing.exit);

/** The "⋯" at the end of a section's header: opens the Arrange sheet. */
export function ArrangeButton({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.more, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={arrangeButtonLabel(name)}
      testID="section-more"
    >
      <DotsIcon color={color.muted} />
    </Pressable>
  );
}

interface Props {
  open: boolean;
  song: Song;
  focusId: ID | null;
  onMove: (occurrenceId: ID, dir: -1 | 1) => void;
  onDelete: (occurrenceId: ID) => void;
  /** Done, the scrim, drag down, Android back. */
  onDone: () => void;
}

/** Arrange song: the parts in play order, each with Up, Down and Delete. */
export function ArrangeSheet({ open, song, focusId, onMove, onDelete, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const rows = arrangeRows(song, focusId);
  return (
    <Sheet inline visible={open} onClose={onDone} maxHeight={0.8} closeLabel="Close" scrimTestID="arrange-backdrop" style={styles.sheet}>
      <View style={[styles.inner, { paddingBottom: 20 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} accessibilityRole="header">
              {ARRANGE_TITLE}
            </Text>
            <Text style={styles.hint}>{ARRANGE_HINT}</Text>
          </View>
          <Pressable style={styles.done} onPress={onDone} accessibilityRole="button" testID="arrange-done">
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <SheetScrollView contentContainerStyle={styles.list} testID="arrange-sheet">
          {rows.length === 0 ? (
            <Text style={styles.empty} testID="arrange-empty">
              {ARRANGE_EMPTY}
            </Text>
          ) : (
            rows.map((row) => <Row key={row.occurrenceId} row={row} onMove={onMove} onDelete={onDelete} />)
          )}
        </SheetScrollView>
      </View>
    </Sheet>
  );
}

function Row({ row, onMove, onDelete }: { row: ArrangeRow; onMove: Props['onMove']; onDelete: Props['onDelete'] }) {
  const [bg, ink] = SECTION_TAG[row.kind];
  const labels = arrangeLabels(row.name);
  const id = row.occurrenceId;
  return (
    <Animated.View
      layout={SLIDE}
      exiting={LEAVE}
      style={[styles.row, row.highlighted && styles.rowOn]}
      testID="arrange-row"
      accessibilityState={{ selected: row.highlighted }}
      // react-native-web doesn't turn accessibilityState into aria-selected.
      aria-selected={row.highlighted}
    >
      <Text style={styles.num} testID="arrange-num" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {row.number}
      </Text>
      <View style={styles.text}>
        <View style={styles.names}>
          <Text style={[styles.name, { backgroundColor: bg, color: ink }]} testID="arrange-name">
            {row.name}
          </Text>
          {row.linked ? (
            <Text style={styles.linked} testID="arrange-linked">
              linked
            </Text>
          ) : null}
        </View>
        <Text style={styles.line} numberOfLines={1} testID="arrange-line">
          {row.firstLine}
        </Text>
      </View>
      <IconButton label={labels.up} disabled={!row.canMoveUp} onPress={() => onMove(id, -1)} testID="arrange-up">
        <ChevronUpIcon color={color.ink} size={22} />
      </IconButton>
      <IconButton label={labels.down} disabled={!row.canMoveDown} onPress={() => onMove(id, 1)} testID="arrange-down">
        <ChevronDownIcon color={color.ink} size={22} />
      </IconButton>
      <IconButton label={labels.del} onPress={() => onDelete(id)} testID="arrange-delete">
        <TrashIcon color={color.danger} size={20} />
      </IconButton>
    </Animated.View>
  );
}

function IconButton({ label, disabled = false, onPress, testID, children }: { label: string; disabled?: boolean; onPress: () => void; testID: string; children: ReactNode }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.icon, pressed && styles.pressed, disabled && styles.off]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  more: { width: 44, height: 36, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  pressed: { backgroundColor: color.pressed },
  sheet: { backgroundColor: color.card, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  inner: { paddingTop: 8, paddingHorizontal: 18, flexShrink: 1 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 },
  headText: { flex: 1 },
  title: { fontSize: 20, fontWeight: '800', color: color.ink },
  hint: { fontSize: 14, color: color.muted, marginTop: 3 },
  done: { height: 44, paddingHorizontal: 18, borderRadius: 16, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  list: { gap: 6 },
  empty: { fontSize: 14, lineHeight: 20, color: color.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingTop: 6, paddingRight: 4, paddingBottom: 6, paddingLeft: 8, borderRadius: 16, borderWidth: 2, borderColor: color.border, backgroundColor: '#FFFFFF' },
  rowOn: { borderColor: color.linked, backgroundColor: HIGHLIGHT_BG },
  num: { width: 22, textAlign: 'center', fontSize: 14, fontWeight: '800', color: color.faint },
  text: { flex: 1, paddingLeft: 6, gap: 3, minWidth: 0 },
  names: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 13, fontWeight: '800', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  linked: { fontSize: 10, fontWeight: '700', color: TAG_INK, backgroundColor: TAG_BG, paddingVertical: 3, paddingHorizontal: 7, borderRadius: 999, overflow: 'hidden' },
  line: { fontSize: 13, color: color.muted },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
});
