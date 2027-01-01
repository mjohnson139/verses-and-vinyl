import { charBoundaries } from '@verses-and-vinyl/domain';
import type { ChordAnchor } from '@verses-and-vinyl/domain';
import type { ComponentRef, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { GestureResponderEvent, TextStyle } from 'react-native';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import type { EntryExitAnimationFunction } from 'react-native-reanimated';
import { duration, spring, timing } from '../ui/motion';
import type { Rect } from '../ui/popoverLayout';
import { color } from '../ui/theme';
import { chordOffsets, letterBox, lineStarts, measureRows, offsetAtPoint, offsetXs, placeChords, spreadSpots, usableLines } from './chordLayout';
import type { ChordSpot, TextLine } from './chordLayout';
import { LYRIC_BREAK_STRATEGY, LYRIC_LINE_HEIGHT, LYRIC_MIN_HEIGHT, LYRIC_PAD_TOP, lyricFont, lyricText } from './lyricText';
import { useTextLines } from './textLines';

export type ChordMode = 'lyrics' | 'chords';

interface Props {
  text: string;
  chords: readonly ChordAnchor[];
  mode: ChordMode;
  /** Lyrics mode: the editable field (`LineField`), drawn under the chords. */
  children?: ReactNode;
  /** Chords mode: a tap on a letter, or after the last one, as a chord offset, with the tap's page y when there is one. */
  onTapOffset?: (offset: number, pageY?: number) => void;
  /** Chords mode: a tap on a chord's pill. */
  onTapChord?: (chord: ChordAnchor, pageY?: number) => void;
  /**
   * Chords mode: the box of the letter at `targetOffset`, in window coordinates, each time it moves, and the y of
   * the middle of a chord pill over it (where a placed chord flies to).
   */
  onTargetMeasured?: (box: Rect, pillY: number) => void;
  /** A chord placed on this line now is flying in: its pill pops in as it lands. */
  landing?: boolean;
  /** Chords mode: this chord's pill is drawn selected (dark, with a pink ring). */
  selectedChordId?: string;
  /** Chords mode: a pink highlight behind the letter at this offset (the picker's target). */
  targetOffset?: number;
}

const PILL_HEIGHT = 21;
/** An empty line reports no layout on iOS and Android: this stands in for it (baseline and cap height estimated from the type). */
const EMPTY_LINE: TextLine = { text: '', x: 0, y: 0, width: 0, height: LYRIC_LINE_HEIGHT, ascender: LYRIC_LINE_HEIGHT / 2 + 6, capHeight: 12 };
const EMPTY_LINES: readonly TextLine[] = [EMPTY_LINE];
/** Space between a pill and the tops of the capitals under it. */
const PILL_GAP = 3;
/** Room under the baseline for descenders (g, p, y) at the lyric size: the popover's arrow stops below it. */
const DESCENT = 6;

const { stiffness, damping, mass } = spring.glide;
/** A nudged chord slides letter by letter (Chords mode only; while typing, pills must follow their letters at once). */
// The web build (tests only) has no glide: its checks read a pill's position the moment it starts to move.
const GLIDE = Platform.OS === 'web' ? undefined : LinearTransition.springify().stiffness(stiffness).damping(damping).mass(mass);
const TARGET_IN = FadeIn.duration(duration.quick);

/** A placed chord pops in: from about half size, with a little bounce. */
const POP_IN: EntryExitAnimationFunction = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.5 }] },
    animations: { opacity: withTiming(1, timing.quick), transform: [{ scale: withSpring(1, spring.pop) }] },
  };
};
/** A chord that flew in from the picker pops in as it lands (`ChordFlight`), not as it is placed. */
// The web build (tests only) pops at once: its checks read a pill's position as soon as it is placed.
const LANDING_IN: EntryExitAnimationFunction =
  Platform.OS === 'web'
    ? POP_IN
    : () => {
        'worklet';
        const wait = duration.flight - 90;
        return {
          initialValues: { opacity: 0, transform: [{ scale: 0.7 }] },
          animations: { opacity: withDelay(wait, withTiming(1, { duration: 60 })), transform: [{ scale: withDelay(wait, withSpring(1, spring.pop)) }] },
        };
      };
/** A removed chord shrinks away. */
const SHRINK_OUT: EntryExitAnimationFunction = () => {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: { opacity: withTiming(0, timing.quick), transform: [{ scale: withTiming(0.5, timing.quick) }] },
  };
};

/**
 * One lyric line with its chords drawn above their letters, in both modes.
 *
 * Lyrics mode: the editable field is drawn as it is, and a transparent `Text`
 * with the same type and width lies exactly on it, so it wraps the same way;
 * its `onTextLayout` says where each visual line starts and where its baseline
 * is. A hidden `Text` that never wraps measures the x of each chord
 * (`chordLayout.measureRows`). Chords mode: the field is swapped for that same
 * `Text`, now visible, so nothing reflows; it measures every letter boundary,
 * and a tap is turned into an offset from them (`offsetAtPoint`).
 */
export function ChordLine({ text, chords, mode, children, onTapOffset, onTapChord, selectedChordId, targetOffset, onTargetMeasured, landing }: Props) {
  // Each measurement keeps the text it was taken for; a stale one is ignored.
  const [layout, setLayout] = useState<{ text: string; lines: TextLine[] } | null>(null);
  const [rowWidths, setRowWidths] = useState<{ rows: string; widths: number[] } | null>(null);
  // An empty line needs no measuring: every chord sits at its start. iOS may send no text layout for an empty Text,
  // and then a chord on an empty line (a new song from the helper) never showed in Lyrics mode (owner, 2026-12-14).
  const empty = text === '';
  const lines = empty ? EMPTY_LINES : layout?.text === text ? usableLines(text, layout.lines, EMPTY_LINE) : null;
  const offsets = mode === 'chords' ? charBoundaries(text) : chordOffsets(chords);
  const rows = lines && !empty ? measureRows(text, lineStarts(text, lines), offsets) : null;
  const xs = empty ? new Map(offsets.map((o) => [o, 0])) : rows && rowWidths?.rows === rows ? offsetXs(offsets, rowWidths.widths) : null;
  const placed = lines && xs ? placeChords(text, lines, chords, xs) : null;
  // The last good spots stay up while a new measurement is on its way, so chords don't blink while typing.
  const [last, setLast] = useState<{ key: string; spots: ChordSpot[] } | null>(null);
  const placedKey = placed ? JSON.stringify(placed) : null;
  if (placed && placedKey !== null && placedKey !== last?.key) setLast({ key: placedKey, spots: placed });
  // Never an old pill for a chord that is gone, and none at all once the line has no layout.
  const spots = placed ?? (lines ? (last?.spots ?? []).filter((p) => chords.some((c) => c.id === p.id)) : []);
  const box = mode === 'chords' && targetOffset !== undefined && lines && xs ? letterBox(text, lines, xs, targetOffset) : null;

  // The target letter's box on screen, for the picker's popover to point at: from the top of the visual line (so it
  // takes in the room above the letter where the chord lands) to just under the letter's baseline.
  const wrap = useRef<ComponentRef<typeof View>>(null);
  const boxKey = box ? `${box.left},${box.top},${box.width},${box.height}` : null;
  useEffect(() => {
    if (!box || !onTargetMeasured) return;
    const line = lines?.find((l) => l.y === box.top) ?? EMPTY_LINE;
    const height = Math.min(box.height, line.ascender + DESCENT);
    // As the pills are placed: from the baseline, up past the capitals and the gap.
    const pill = line.ascender - line.capHeight - PILL_GAP - PILL_HEIGHT / 2;
    wrap.current?.measureInWindow((x, y) => {
      const top = y + box.top + LYRIC_PAD_TOP;
      onTargetMeasured({ x: x + box.left, y: top, width: box.width, height }, top + pill);
    });
    // Measured again only when the box moves: `box` is a new object each render, and the callback is a state setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxKey]);

  const { ref: mirrorRef, onTextLayout: onMirrorLayout } = useTextLines((next) => setLayout({ text, lines: next }), `${mode}\u0000${text}`);
  const { ref: measurerRef, onTextLayout: onMeasurerLayout } = useTextLines(
    (next) => rows !== null && next.length === offsets.length + 1 && setRowWidths({ rows, widths: next.map((l) => l.width) }),
    rows ?? '',
  );

  const onPressLine = (e: GestureResponderEvent) => {
    if (!lines || !xs || !onTapOffset) return;
    // iOS and Android give locationX/Y in the Text's box; react-native-web passes the DOM click, which has offsetX/Y.
    const ne = e.nativeEvent as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number; pageY?: number };
    const x = ne.locationX ?? ne.offsetX;
    const y = ne.locationY ?? ne.offsetY;
    // An activation with no point (a screen reader's double-tap on Android) adds a chord at the end of the line.
    if (x === undefined || y === undefined) return onTapOffset(text.length);
    const at = offsetAtPoint(text, lines, xs, x, y - LYRIC_PAD_TOP);
    if (at !== null) onTapOffset(at, ne.pageY);
  };

  // The chords on this line before the latest change to them: a pill for any other chord pops in (not on opening
  // the song, a mode switch or a late measurement).
  const chordIds = chords.map((c) => c.id).join('\u0000');
  const [ids, setIds] = useState({ now: chordIds, before: chordIds });
  if (ids.now !== chordIds) setIds({ now: chordIds, before: ids.now });
  const known = ids.before.split('\u0000');

  const chordsMode = mode === 'chords';
  return (
    <View ref={wrap} style={styles.wrap}>
      {chordsMode ? null : children}
      {/* Behind the letters: the text is transparent over it. */}
      {box ? <Animated.View entering={TARGET_IN} style={[styles.target, { ...box, top: box.top + LYRIC_PAD_TOP }]} pointerEvents="none" /> : null}
      <Text
        ref={mirrorRef as never}
        onTextLayout={onMirrorLayout}
        textBreakStrategy={LYRIC_BREAK_STRATEGY}
        android_hyphenationFrequency="none"
        accessible={chordsMode}
        importantForAccessibility={chordsMode ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!chordsMode}
        accessibilityHint={chordsMode ? 'Tap a letter to add a chord' : undefined}
        onPress={chordsMode ? onPressLine : undefined}
        suppressHighlighting
        testID={chordsMode ? 'chord-line' : 'lyric-mirror'}
        style={[lyricText, chordsMode ? styles.shown : [styles.over, styles.clear]]}
      >
        {text}
      </Text>
      {rows !== null ? (
        <Text
          ref={measurerRef as never}
          onTextLayout={onMeasurerLayout}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[lyricFont, styles.measurer]}
        >
          {rows}
        </Text>
      ) : null}
      <View style={styles.pills} pointerEvents="box-none" importantForAccessibility={chordsMode ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!chordsMode}>
        {spreadSpots(spots).map((s) => {
          const chord = chords.find((c) => c.id === s.id);
          const place = { left: s.x - 3, top: s.baseline - s.capHeight - PILL_GAP - PILL_HEIGHT };
          const pill =
            chordsMode && chord && onTapChord ? (
              <Pressable style={[styles.pill, styles.pillBold, s.id === selectedChordId && styles.pillSelected]} onPress={(e) => onTapChord(chord, e.nativeEvent.pageY)} accessibilityRole="button" accessibilityLabel={`Chord ${s.symbol}, tap to edit`} testID="chord-pill">
                <Text style={[styles.pillText, styles.pillTextBold]}>{s.symbol}</Text>
              </Pressable>
            ) : (
              <ChordPill symbol={s.symbol} bold={chordsMode} />
            );
          // The same element in both modes, so a mode switch never remounts or animates a pill.
          return (
            <Animated.View
              key={s.id}
              style={[styles.place, place]}
              pointerEvents={chordsMode ? 'box-none' : 'none'}
              entering={chordsMode && !known.includes(s.id) ? (landing ? LANDING_IN : POP_IN) : undefined}
              layout={chordsMode ? GLIDE : undefined}
              exiting={chordsMode ? SHRINK_OUT : undefined}
            >
              {pill}
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** A chord's tag, to look at and not to tap: bold in Chords mode, soft in Lyrics mode. */
export function ChordPill({ symbol, bold }: { symbol: string; bold: boolean }) {
  return (
    <View style={[styles.pill, bold ? styles.pillBold : styles.pillSoft]} pointerEvents="none" testID="chord-pill">
      <Text style={[styles.pillText, bold ? styles.pillTextBold : styles.pillTextSoft]}>{symbol}</Text>
    </View>
  );
}

/** The measuring rows never wrap (a row is at most one visual line, and the column is 560 wide) and are never seen. */
const hidden = { position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0, pointerEvents: 'none' } as TextStyle;

const styles = StyleSheet.create({
  wrap: { position: 'relative', width: '100%' },
  over: { ...StyleSheet.absoluteFill, pointerEvents: 'none' } as TextStyle,
  clear: { color: 'transparent' },
  shown: { width: '100%', minHeight: LYRIC_MIN_HEIGHT, color: color.ink },
  measurer: hidden,
  pills: { position: 'absolute', top: LYRIC_PAD_TOP, left: 0, right: 0, height: 0, overflow: 'visible' },
  place: { position: 'absolute' },
  pill: { height: PILL_HEIGHT, paddingHorizontal: 7, borderRadius: 999, justifyContent: 'center' },
  pillSoft: { backgroundColor: '#FFE0EB' },
  pillBold: { backgroundColor: color.pink, shadowColor: color.pinkDeep, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  pillSelected: { backgroundColor: color.ink, boxShadow: `0 0 0 3px ${color.undo}` },
  target: { position: 'absolute', backgroundColor: color.target, borderRadius: 6 },
  pillText: { fontSize: 13, lineHeight: 15, fontWeight: '800' },
  pillTextSoft: { color: '#A3104A' },
  pillTextBold: { color: '#fff' },
});
