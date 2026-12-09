import type { Song, Version } from '@verses-and-vinyl/domain';
import { useEffect, useState } from 'react';
import type { TextStyle } from 'react-native';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../ui/haptics';
import { history, historyEasing } from '../ui/motion';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { color } from '../ui/theme';
import { Vinyl } from '../ui/Vinyl';
import { HISTORY_COPY, labelColor, savedCount, versionRow } from './historySheet';
import type { VersionRow } from './historySheet';

interface Props {
  open: boolean;
  song: Song;
  versions: Version[];
  now: number;
  onSave: (name: string) => void;
  onCompare: (version: Version) => void;
  onClose: () => void;
}

// The web build (tests only) has no entering motion: its checks read rows the moment they appear.
const web = Platform.OS === 'web';
const SLIDE_IN = web
  ? undefined
  : FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: -history.slideFrom }] })
      .duration(history.slideIn)
      .easing(historyEasing)
      .reduceMotion(ReduceMotion.System);

/**
 * The History sheet (#89): the app's own colours and sheet, a plain header, the name field and Save on one row, and
 * one white card that lists the saved versions. Each version keeps a small record in its own label colour. Nothing
 * moves until the songwriter saves: then the new row slides in and its record makes one half turn.
 */
export function HistorySheet({ open, song, versions, now, onSave, onCompare, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [name, setName] = useState('');
  // The versions already listed when the sheet opened. Only a version saved after that gets the slide and the turn.
  // Set during render (React's "adjust state when a prop changes" pattern), so the first open frame marks nothing.
  const [seen, setSeen] = useState<Set<string> | null>(null);
  if (open && !seen) setSeen(new Set(versions.map((v) => v.id)));
  if (!open && seen) setSeen(null);
  const save = () => {
    haptic.save();
    onSave(name);
    setName('');
  };
  return (
    <Sheet inline avoidKeyboard visible={open} onClose={onClose} maxHeight={0.92} closeLabel="Close history" style={styles.sheet}>
      <View testID="history-panel" style={[styles.inner, { minHeight: Math.min(height * 0.7, 640), paddingBottom: 18 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {HISTORY_COPY.title}
          </Text>
          <Pressable style={({ pressed }) => [styles.close, pressed && styles.closePressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="history-close" hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <View style={styles.saveRow}>
          {/* The field sits in its own box: on iOS a TextInput that was itself a flex child of the row drew its
              placeholder too low and cut it off (owner, 2026-12-09, on the cd3c9ae preview build). */}
          <View style={styles.field}>
            <TextInput
              testID="version-name"
              style={styles.input}
              value={name}
              onChangeText={setName}
              onSubmitEditing={save}
              placeholder={HISTORY_COPY.placeholder}
              placeholderTextColor={color.faint}
              accessibilityLabel="Version name"
              autoComplete="off"
              returnKeyType="done"
              maxLength={200}
            />
          </View>
          <Pressable onPress={save} style={({ pressed }) => [styles.save, pressed && styles.savePressed]} accessibilityRole="button" accessibilityLabel="Save version" testID="version-save">
            <Text style={styles.saveText}>{HISTORY_COPY.save}</Text>
          </Pressable>
        </View>

        <Text style={styles.count}>{savedCount(versions.length)}</Text>
        <SheetScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" testID="history-sheet">
          {versions.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{HISTORY_COPY.emptyTitle}</Text>
              <Text style={styles.emptyText}>{HISTORY_COPY.emptyText}</Text>
            </View>
          ) : (
            <View style={styles.card}>
              {versions.map((v, i) => (
                <Row key={v.id} row={versionRow(v, song, now)} first={i === 0} fresh={!!seen && !seen.has(v.id)} onCompare={() => onCompare(v)} />
              ))}
            </View>
          )}
        </SheetScrollView>
      </View>
    </Sheet>
  );
}

/** One version: a small record, the name, who and when, a "Now" tag on the one that matches the song, a chevron. */
function Row({ row, first, fresh, onCompare }: { row: VersionRow; first: boolean; fresh: boolean; onCompare: () => void }) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(fresh && !reduced && !web ? history.turnFrom : 0);
  useEffect(() => {
    if (turn.get() !== 0) turn.set(withTiming(0, { duration: history.halfTurn, easing: historyEasing, reduceMotion: ReduceMotion.System }));
  }, [turn]);
  const recordStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View entering={fresh ? SLIDE_IN : undefined} style={[styles.row, !first && styles.rowRule]} testID="version-row">
      <Pressable
        style={({ pressed }) => [styles.rowPress, pressed && !row.matchesNow && styles.rowPressed]}
        onPress={row.matchesNow ? undefined : onCompare}
        disabled={row.matchesNow}
        testID={row.matchesNow ? undefined : 'version-compare'}
        accessibilityRole={row.matchesNow ? undefined : 'button'}
        accessibilityLabel={row.matchesNow ? `${row.title}, ${row.meta}, ${HISTORY_COPY.nowLabel}` : `Compare ${row.title}, ${row.meta}`}
      >
        <Animated.View style={recordStyle}>
          <Vinyl size={30} label={labelColor(row.id)} />
        </Animated.View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {row.title}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {row.meta}
          </Text>
        </View>
        {row.matchesNow ? (
          <View style={styles.now}>
            <Text style={styles.nowText}>{HISTORY_COPY.now}</Text>
          </View>
        ) : (
          <Text style={styles.chevron}>›</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const noOutline = (web ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  // The same sheet as Key & tempo (SongDetails.tsx).
  sheet: {
    backgroundColor: color.page,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: color.border,
  },
  inner: { paddingTop: 8, paddingHorizontal: 16, flexShrink: 1 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  title: { flex: 1, minWidth: 0, fontSize: 22, lineHeight: 28, fontWeight: '800', color: color.ink },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  closePressed: { backgroundColor: color.pressed },
  closeText: { fontSize: 18, fontWeight: '700', color: color.ink },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  field: { flex: 1, minWidth: 0 },
  input: {
    ...noOutline,
    // A fixed height with no vertical padding keeps the placeholder whole on iOS (owner, 2026-12-06: it was cut off).
    // No flex and no textAlignVertical on iOS: the placeholder sat too low there (owner, 2026-12-09).
    height: 44,
    paddingVertical: 0,
    paddingHorizontal: 14,
    ...(Platform.OS === 'android' ? { textAlignVertical: 'center' as const } : {}),
    fontSize: 16,
    color: color.ink,
    backgroundColor: color.card,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: color.border,
  },
  save: { height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  savePressed: { backgroundColor: color.pinkDeep },
  saveText: { fontSize: 16, fontWeight: '700', color: color.onAccent },
  count: { fontSize: 13, color: color.muted, marginTop: 16, marginBottom: 8, paddingLeft: 4 },
  list: { paddingBottom: 8 },
  card: { backgroundColor: color.card, borderRadius: 20, overflow: 'hidden', borderWidth: 2, borderColor: color.border },
  row: { backgroundColor: color.card },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  rowPress: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 8 },
  rowPressed: { backgroundColor: color.rowHighlight },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600', color: color.ink },
  rowMeta: { fontSize: 13, color: color.muted },
  now: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: color.chorusBg },
  nowText: { fontSize: 12, fontWeight: '700', color: color.chorusInk },
  chevron: { fontSize: 24, lineHeight: 26, color: color.faint, marginLeft: 2 },
  empty: { alignItems: 'center', paddingVertical: 26, gap: 6 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: color.ink },
  emptyText: { fontSize: 14, color: color.muted, textAlign: 'center' },
});
