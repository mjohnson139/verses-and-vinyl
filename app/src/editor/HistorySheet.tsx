import type { Song, Version } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import type { TextStyle } from 'react-native';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../ui/haptics';
import { spin, spring } from '../ui/motion';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { color } from '../ui/theme';
import { Vinyl } from '../ui/Vinyl';
import { HISTORY_COPY, crateCount, labelColor, versionRow } from './historySheet';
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

// The web build (tests only) has no entering or layout motion: its checks read rows the moment they appear.
const web = Platform.OS === 'web';
const { stiffness, damping, mass } = spring.bounce;
const DROP_IN = (i: number) =>
  web
    ? undefined
    : FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: -36 }] })
        .delay(Math.min(i, 8) * 55)
        .springify()
        .stiffness(stiffness)
        .damping(damping)
        .mass(mass);
const SHUFFLE = web ? undefined : LinearTransition.springify().stiffness(spring.glide.stiffness).damping(spring.glide.damping).mass(spring.glide.mass);
const POP = web ? undefined : ZoomIn.springify().stiffness(stiffness).damping(damping).mass(mass);

/** The colours of the crate: a dark record shop, lit by the app's pinks. */
const shop = {
  bg: '#241030',
  card: '#33183F',
  cardHi: '#3F1E4E',
  ink: '#FFFFFF',
  soft: '#E7D2F0',
  faint: '#B596C4',
  line: 'rgba(255, 255, 255, 0.10)',
  field: '#1A0B23',
};

/**
 * The History sheet as a record crate (owner, 2026-12-06: "make something fun to use"). Each saved version is a
 * record in a coloured sleeve. Saving presses a new one, which drops into the crate with a burst of notes; Compare
 * slides a record out of its sleeve and spins it before the compare view opens. The version that matches the song
 * now spins on its own, with a little level meter.
 */
export function HistorySheet({ open, song, versions, now, onSave, onCompare, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  // On a phone the Compare button is a round play button, so a long name has room.
  const compact = width < 500;
  const [name, setName] = useState('');
  const [bursts, setBursts] = useState(0);
  const save = () => {
    haptic.save();
    setBursts((n) => n + 1);
    onSave(name);
    setName('');
  };
  return (
    <Sheet inline avoidKeyboard visible={open} onClose={onClose} maxHeight={0.92} closeLabel="Close history" scrimOpacity={0.5} style={styles.sheet}>
      <View testID="history-panel" style={[styles.inner, { minHeight: Math.min(height * 0.7, 640), paddingBottom: 18 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <HeaderRecord open={open} />
          <View style={styles.headText}>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
              {HISTORY_COPY.title}
            </Text>
            <Text style={styles.sub}>{HISTORY_COPY.sub}</Text>
          </View>
          <Pressable style={({ pressed }) => [styles.close, pressed && styles.closePressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="history-close" hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <View style={styles.press}>
          <Text style={styles.kicker}>{HISTORY_COPY.press.toUpperCase()}</Text>
          <TextInput
            testID="version-name"
            style={styles.input}
            value={name}
            onChangeText={setName}
            onSubmitEditing={save}
            placeholder={HISTORY_COPY.placeholder}
            placeholderTextColor={shop.faint}
            accessibilityLabel="Version name"
            autoComplete="off"
            returnKeyType="done"
            maxLength={200}
          />
          <View>
            <SaveButton onPress={save} />
            {bursts > 0 ? <Burst key={bursts} /> : null}
          </View>
        </View>

        <View style={styles.crateHead}>
          <Text style={styles.crateLabel}>YOUR CRATE</Text>
          <Text style={styles.crateCount}>{crateCount(versions.length)}</Text>
        </View>
        <SheetScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" testID="history-sheet">
          {versions.length === 0 ? (
            <Empty open={open} />
          ) : (
            versions.map((v, i) => {
              const row = versionRow(v, song, now);
              return <Record key={v.id} index={i} row={row} compact={compact} onCompare={() => onCompare(v)} />;
            })
          )}
        </SheetScrollView>
      </View>
    </Sheet>
  );
}

/** The big record in the header: drops in with a spin as the sheet comes up, then keeps turning. */
function HeaderRecord({ open }: { open: boolean }) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(reduced ? 0 : -200);
  const scale = useSharedValue(reduced ? 1 : 0.4);
  useEffect(() => {
    if (!open || reduced) return;
    turn.set(-200);
    scale.set(0.4);
    turn.set(withSpring(0, { ...spring.bounce, stiffness: 160 }));
    scale.set(withDelay(60, withSpring(1, spring.bounce)));
  }, [open, reduced, turn, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }, { scale: scale.get() }] }));
  return (
    <Animated.View style={[styles.headRecord, style]}>
      <Vinyl size={58} label={color.pink} spinning={open} />
    </Animated.View>
  );
}

/** A chunky button that squashes under a thumb and springs back. */
function SaveButton({ onPress }: { onPress: () => void }) {
  const squash = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: 2 - squash.get() }, { scaleY: squash.get() }] }));
  return (
    <Animated.View style={style}>
      <Pressable
        onPressIn={() => squash.set(withTiming(0.9, { duration: 70, reduceMotion: ReduceMotion.System }))}
        onPressOut={() => squash.set(withSpring(1, spring.bounce))}
        onPress={onPress}
        style={({ pressed }) => [styles.save, pressed && styles.savePressed]}
        accessibilityRole="button"
        testID="version-save"
      >
        <View style={styles.saveDisc}>
          <Vinyl size={26} label="#FFD1E2" />
        </View>
        <Text style={styles.saveText}>{HISTORY_COPY.save}</Text>
      </Pressable>
    </Animated.View>
  );
}

const NOTES = ['♪', '♫', '✦', '♪', '✶', '♬', '✦', '♫'];
const SPARKS = ['#FFFFFF', '#FFD54A', color.sparkle, '#C9B8FF'];

/** Notes and sparkles that fly out of the Save button and fade. */
function Burst() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <View style={styles.burst} pointerEvents="none">
      {NOTES.map((n, i) => (
        <Particle key={i} glyph={n} tint={SPARKS[i % SPARKS.length]!} angle={(i / NOTES.length) * Math.PI * 2 - Math.PI / 2} />
      ))}
    </View>
  );
}

function Particle({ glyph, tint, angle }: { glyph: string; tint: string; angle: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }));
  }, [t]);
  const style = useAnimatedStyle(() => {
    const d = 26 + 70 * t.get();
    return {
      opacity: 1 - t.get(),
      transform: [{ translateX: Math.cos(angle) * d * 1.6 }, { translateY: Math.sin(angle) * d - 18 * t.get() }, { scale: 0.6 + 0.8 * t.get() }, { rotate: `${t.get() * 90}deg` }],
    };
  });
  return <Animated.Text style={[styles.particle, { color: tint }, style]}>{glyph}</Animated.Text>;
}

/** One version: a record in a sleeve. */
function Record({ index, row, compact, onCompare }: { index: number; row: VersionRow; compact: boolean; onCompare: () => void }) {
  const reduced = useReducedMotion();
  const out = useSharedValue(0);
  const turn = useSharedValue(0);
  const busy = useRef(false);
  const label = labelColor(row.id);
  const compare = () => {
    if (busy.current) return;
    if (web || reduced) return onCompare();
    busy.current = true;
    haptic.spin();
    out.set(withSequence(withSpring(1, spring.bounce), withDelay(260, withTiming(0, { duration: 200 }))));
    turn.set(withTiming(turn.get() + 360, { duration: spin.out, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }));
    setTimeout(() => {
      busy.current = false;
      onCompare();
    }, 360);
  };
  const discStyle = useAnimatedStyle(() => ({ transform: [{ translateX: 24 + 22 * out.get() }, { rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View entering={DROP_IN(index)} layout={SHUFFLE} style={[styles.row, row.matchesNow && styles.rowNow]} testID="version-row">
      <Pressable style={styles.rowPress} onPress={row.matchesNow ? undefined : compare} disabled={row.matchesNow} accessible={false}>
        <View style={styles.sleeveWrap}>
          <Animated.View style={[styles.rowDisc, discStyle]}>
            <Vinyl size={48} label={label} spinning={row.matchesNow} />
          </Animated.View>
          <View style={[styles.sleeve, { backgroundColor: label }]}>
            <Text style={styles.sleeveLetter}>{row.title.trim().charAt(0).toUpperCase() || '♪'}</Text>
          </View>
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {row.title}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {row.meta}
          </Text>
          {row.matchesNow ? (
            <Animated.View entering={POP} style={styles.now}>
              <Meter />
              <Text style={styles.nowText}>{HISTORY_COPY.nowPlaying}</Text>
            </Animated.View>
          ) : null}
        </View>
        {row.matchesNow ? null : (
          <Pressable
            style={({ pressed }) => [styles.compare, compact && styles.compareRound, pressed && styles.comparePressed]}
            onPress={compare}
            testID="version-compare"
            accessibilityRole="button"
            accessibilityLabel={`Compare ${row.title}`}
          >
            <Text style={[styles.compareIcon, compact && styles.compareIconRound]}>▶</Text>
            {compact ? null : <Text style={styles.compareText}>{HISTORY_COPY.compare}</Text>}
          </Pressable>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Three bars that bounce like a level meter, next to "matches now". */
function Meter() {
  return (
    <View style={styles.meter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Bar period={380} />
      <Bar period={520} />
      <Bar period={300} />
    </View>
  );
}

function Bar({ period }: { period: number }) {
  const reduced = useReducedMotion();
  const h = useSharedValue(0.5);
  useEffect(() => {
    if (reduced) return;
    h.set(withRepeat(withSequence(withTiming(1, { duration: period }), withTiming(0.25, { duration: period })), -1, true));
  }, [h, period, reduced]);
  const style = useAnimatedStyle(() => ({ height: 3 + 9 * h.get() }));
  return <Animated.View style={[styles.bar, style]} />;
}

/** No versions yet: a lonely record that wobbles. */
function Empty({ open }: { open: boolean }) {
  const reduced = useReducedMotion();
  const tilt = useSharedValue(0);
  useEffect(() => {
    if (!open || reduced) return;
    tilt.set(withRepeat(withSequence(withTiming(-8, { duration: 700 }), withTiming(8, { duration: 700 })), -1, true));
  }, [open, reduced, tilt]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.get()}deg` }] }));
  return (
    <View style={styles.empty}>
      <Animated.View style={style}>
        <Vinyl size={84} label={color.lyricsThumb} spinning={false} />
      </Animated.View>
      <Text style={styles.emptyTitle}>{HISTORY_COPY.emptyTitle}</Text>
      <Text style={styles.emptyText}>{HISTORY_COPY.emptyText}</Text>
    </View>
  );
}

const noOutline = (web ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  sheet: { backgroundColor: shop.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  inner: { paddingTop: 8, paddingHorizontal: 18, flexShrink: 1 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.22)', alignSelf: 'center', marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headRecord: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 8, borderRadius: 29 },
  headText: { flex: 1, minWidth: 0 },
  title: { fontSize: 30, lineHeight: 34, fontWeight: '900', color: shop.ink, letterSpacing: -0.5 },
  sub: { fontSize: 14, lineHeight: 19, color: shop.soft, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255, 255, 255, 0.10)', alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  closePressed: { backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  closeText: { fontSize: 18, fontWeight: '800', color: shop.ink },
  press: { marginTop: 18, padding: 14, borderRadius: 24, backgroundColor: shop.card, gap: 10, borderWidth: 1, borderColor: shop.line },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1.6, color: color.sparkle },
  input: {
    ...noOutline,
    // A fixed height with no vertical padding keeps the placeholder whole on iOS (owner, 2026-12-06: it was cut off).
    height: 52,
    paddingVertical: 0,
    paddingHorizontal: 16,
    textAlignVertical: 'center',
    minWidth: 0,
    fontSize: 17,
    color: shop.ink,
    backgroundColor: shop.field,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 141, 183, 0.35)',
  },
  save: {
    height: 56,
    borderRadius: 18,
    backgroundColor: color.pink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderBottomWidth: 5,
    borderBottomColor: color.bigShadow,
  },
  savePressed: { borderBottomWidth: 2, marginTop: 3 },
  saveDisc: { width: 26, height: 26 },
  saveText: { fontSize: 17, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.2 },
  burst: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 2, elevation: 6 },
  particle: { position: 'absolute', fontSize: 24, fontWeight: '900', textShadowColor: 'rgba(0, 0, 0, 0.35)', textShadowRadius: 4 },
  crateHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
  crateLabel: { fontSize: 11, fontWeight: '900', letterSpacing: 1.6, color: shop.faint },
  crateCount: { fontSize: 13, fontWeight: '800', color: shop.soft },
  list: { gap: 10, paddingBottom: 8 },
  row: { borderRadius: 20, backgroundColor: shop.card, borderWidth: 1, borderColor: shop.line },
  rowNow: { backgroundColor: shop.cardHi, borderColor: 'rgba(255, 141, 183, 0.45)' },
  rowPress: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingVertical: 10, paddingLeft: 10, paddingRight: 12 },
  sleeveWrap: { width: 80, height: 56, justifyContent: 'center' },
  rowDisc: { position: 'absolute', left: 4 },
  sleeve: { width: 56, height: 56, borderRadius: 10, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 3, height: 3 }, elevation: 4 },
  sleeveLetter: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '800', color: shop.ink },
  rowMeta: { fontSize: 12, color: shop.faint, marginTop: 2 },
  now: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(255, 141, 183, 0.18)' },
  nowText: { fontSize: 12, fontWeight: '800', color: color.sparkle },
  meter: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12 },
  bar: { width: 3, borderRadius: 2, backgroundColor: color.sparkle },
  compare: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: color.pink },
  compareRound: { width: 48, height: 48, paddingHorizontal: 0, justifyContent: 'center' },
  compareIconRound: { fontSize: 16, marginLeft: 3 },
  comparePressed: { backgroundColor: color.pinkDeep, transform: [{ scale: 0.95 }] },
  compareIcon: { fontSize: 11, color: '#FFFFFF' },
  compareText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
  empty: { alignItems: 'center', paddingVertical: 26, gap: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '900', color: shop.ink, marginTop: 10 },
  emptyText: { fontSize: 14, color: shop.soft, textAlign: 'center' },
});
