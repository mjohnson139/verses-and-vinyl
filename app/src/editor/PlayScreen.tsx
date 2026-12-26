import type { Song } from '@verses-and-vinyl/domain';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import type { GestureTouchEvent } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clockText } from '../music/playerMath';
import { createPlaySession, firstPlayState } from '../music/playSession';
import type { PlayState } from '../music/playSession';
import { tuneLength } from '../music/tune';
import { useNotePlayer } from '../music/useNotePlayer';
import { haptic } from '../ui/haptics';
import { PlayIcon } from '../ui/icons';
import { color, line, radius } from '../ui/theme';
import { createFingers, layoutKeys } from './playKeys';

/** Wide enough for two hands on a tablet, without keys as wide as doors. */
const PAD_MAX = 900;
const spoken = (name: string) => name.replace('#', ' sharp').replace(/b$/, ' flat');

interface Props {
  open: boolean;
  song: Song;
  /** One of the 24 keys: the song's, or C major when it has none. */
  songKey: string;
  onClose: () => void;
}

/** A full screen to play a tune on (#256): the words above, two octaves of keys below. It never changes the song. */
export function PlayScreen({ open, ...props }: Props) {
  return (
    <Modal visible={open} animationType="slide" onRequestClose={props.onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']}>
      {/* A closed Modal renders nothing, so the page is new each time; while it slides away it keeps its content. */}
      <GestureHandlerRootView style={styles.fill}><PlayPage {...props} /></GestureHandlerRootView>
    </Modal>
  );
}

function PlayPage({ song, songKey, onClose }: Omit<Props, 'open'>) {
  const insets = useSafeAreaInsets();
  const player = useNotePlayer();
  const [state, setState] = useState<PlayState>(() => firstPlayState(song.id));
  const [session] = useState(() => createPlaySession(song.id, player.note, setState));
  // Leaving ends the recording and keeps it.
  useEffect(() => session.stop, [session]);

  const [low, setLow] = useState(false);
  const [pad, setPad] = useState({ width: 0, height: 0 });
  const keys = useMemo(() => layoutKeys(songKey, low ? -1 : 0, pad.width, pad.height), [songKey, low, pad]);
  useEffect(() => {
    if (!keys.length) return;
    // The notes of the key first: they are the ones most likely to be played next.
    const first = [...keys].sort((a, b) => Number(a.size === 'small') - Number(b.size === 'small'));
    player.prepare([...new Set(first.map((k) => k.midi))]);
  }, [player, keys]);

  const [fingers] = useState(() =>
    createFingers(
      (k) => {
        haptic.tick();
        session.press(k.midi);
      },
      (k) => session.lift(k.midi),
    ),
  );
  // In the background the timers stop, and all the late notes would sound at once on the way back.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'background') return;
      fingers.allUp();
      session.stop();
    });
    return () => sub.remove();
  }, [fingers, session]);

  // The gesture library passes on a new handler late (a frame on the web), and a touch in between would play the old
  // keys. So the handler stays the same, and `fingers` knows the keys that are on the screen.
  useLayoutEffect(() => fingers.show(keys), [fingers, keys]);
  // Every finger on its own, from the moment it lands. No tap or slide to recognise first, so nothing waits.
  const touch = useMemo(() => {
    const follow = (e: GestureTouchEvent) => e.changedTouches.forEach((t) => fingers.touch(t.id, t.x, t.y));
    return Gesture.Manual()
      .runOnJS(true)
      .shouldCancelWhenOutside(false)
      .onTouchesDown(follow)
      .onTouchesMove(follow)
      .onTouchesUp((e) => e.changedTouches.forEach((t) => fingers.up(t.id)))
      .onTouchesCancelled(() => fingers.allUp())
      .onFinalize(() => fingers.allUp());
  }, [fingers]);

  const { mode, tune, count, down } = state;
  const notes = (n: number) => (n === 1 ? '1 note' : `${n} notes`);
  const status =
    mode === 'recording'
      ? count
        ? `Recording: ${notes(count)}`
        : 'Recording starts with your first note'
      : tune
        ? `Your tune: ${notes(tune.length)}, ${clockText(Math.ceil(tuneLength(tune) / 1000))}. It stays until you close the app.`
        : 'Tap Record, then play your tune.';
  const done = () => {
    session.stop();
    onClose();
  };
  const canPlay = !!tune && mode !== 'recording';

  return (
    <View style={[styles.page, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12), paddingLeft: insets.left, paddingRight: insets.right }]} testID="play-screen">
      <View style={styles.head}>
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {song.title || 'Untitled'}
          </Text>
          <Text style={styles.sub} testID="play-key">
            {songKey}
          </Text>
        </View>
        <Pressable testID="play-close" style={({ pressed }) => [styles.button, styles.alt, pressed && styles.pressed]} onPress={done} accessibilityRole="button">
          <Text style={[styles.buttonText, styles.altText]}>Done</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.words} contentContainerStyle={styles.wordsInner} testID="play-words">
        {song.arrangement.map((occ) => {
          const section = song.sections[occ.sectionId];
          if (!section) return null;
          return (
            <View key={occ.id} style={styles.section}>
              <Text style={styles.sectionName}>{section.name}</Text>
              {section.lines.map((l) =>
                l.text.trim() ? (
                  <Text key={l.id} style={styles.lyric}>
                    {l.text}
                  </Text>
                ) : null,
              )}
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.foot}>
        <Text style={styles.status} testID="play-status" numberOfLines={2} accessibilityLiveRegion="polite">
          {status}
        </Text>
        <View style={styles.controls}>
          <Pressable
            testID="play-record"
            style={({ pressed }) => [styles.button, styles.grow, mode === 'recording' && styles.recording, pressed && styles.pressed]}
            onPress={mode === 'recording' ? session.stop : session.record}
            accessibilityRole="button"
          >
            <View style={mode === 'recording' ? styles.square : styles.dot} />
            <Text style={styles.buttonText}>{mode === 'recording' ? 'Stop' : 'Record'}</Text>
          </Pressable>
          <Pressable
            testID="play-tune"
            style={({ pressed }) => [styles.button, styles.grow, styles.alt, !canPlay && styles.off, pressed && styles.pressed]}
            onPress={mode === 'playing' ? session.stop : session.play}
            disabled={!canPlay}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canPlay }}
          >
            {mode === 'playing' ? <View style={[styles.square, styles.altSquare]} /> : <PlayIcon color={canPlay ? color.verseInk : color.muted} size={16} />}
            <Text style={[styles.buttonText, styles.altText, !canPlay && styles.offText]}>{mode === 'playing' ? 'Stop' : 'Play'}</Text>
          </Pressable>
          <Pressable
            testID="play-octave"
            style={({ pressed }) => [styles.button, styles.grow, styles.alt, pressed && styles.pressed]}
            onPress={() => {
              fingers.allUp();
              setLow((l) => !l);
            }}
            accessibilityRole="button"
            accessibilityHint="Moves the keys one octave"
          >
            <Text style={[styles.buttonText, styles.altText]}>{low ? 'Higher' : 'Lower'}</Text>
          </Pressable>
        </View>
        <GestureDetector gesture={touch}>
          <View style={styles.pad} testID="play-pad" onLayout={(e) => setPad({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
            {keys.map((k) => {
              const on = down.has(k.midi);
              const big = k.size === 'big';
              return (
                <View
                  key={k.id}
                  testID={`play-key-${k.midi}${k.id === '1-0' ? '-again' : ''}`}
                  style={[styles.slot, { left: k.x, top: k.y, width: k.width, height: k.height }]}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={spoken(k.name)}
                  accessibilityActions={[{ name: 'activate' }]}
                  onAccessibilityAction={() => {
                    session.press(k.midi);
                    session.lift(k.midi);
                  }}
                >
                  <View style={[styles.key, big ? styles.big : styles.small, k.home && styles.home, on && styles.on]}>
                    <Text style={[big ? styles.name : styles.smallName, k.home && styles.homeName, on && styles.onName]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
                      {k.name}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </GestureDetector>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: color.page },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  titles: { flex: 1 },
  title: { fontSize: 20, fontWeight: '800', color: color.ink },
  sub: { fontSize: 13, fontWeight: '700', color: color.muted },
  words: { flex: 1, borderTopWidth: line.width, borderBottomWidth: line.width, borderColor: line.color, backgroundColor: color.card },
  wordsInner: { padding: 16, gap: 14, width: '100%', maxWidth: PAD_MAX, alignSelf: 'center' },
  section: { gap: 4 },
  sectionName: { fontSize: 13, fontWeight: '800', color: color.muted },
  lyric: { fontSize: 17, lineHeight: 25, fontWeight: '500', color: color.ink },
  foot: { height: '62%', maxHeight: 520, width: '100%', maxWidth: PAD_MAX, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  status: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: color.muted, textAlign: 'center' },
  controls: { flexDirection: 'row', gap: 8 },
  button: { minHeight: 44, flexDirection: 'row', gap: 8, paddingHorizontal: 14, borderRadius: radius.control, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, paddingHorizontal: 6 },
  buttonText: { fontSize: 15, fontWeight: '800', color: color.onAccent },
  alt: { backgroundColor: color.verseBg },
  altText: { color: color.verseInk },
  recording: { backgroundColor: color.pink },
  off: { backgroundColor: color.disabled },
  offText: { color: color.muted },
  pressed: { opacity: 0.7 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.remove },
  square: { width: 11, height: 11, borderRadius: 2, backgroundColor: color.onAccent },
  altSquare: { backgroundColor: color.verseInk },
  pad: { flex: 1 },
  slot: { position: 'absolute', paddingHorizontal: 2 },
  key: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  big: { borderRadius: 12, backgroundColor: color.verseBg, paddingBottom: 12 },
  small: { borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: color.ink, paddingBottom: 8 },
  home: { backgroundColor: color.chorusBg },
  on: { backgroundColor: color.pink },
  name: { fontSize: 17, fontWeight: '800', color: color.verseInk },
  smallName: { fontSize: 11, fontWeight: '700', color: color.darkText },
  homeName: { color: color.chorusInk },
  onName: { color: color.onAccent },
});
