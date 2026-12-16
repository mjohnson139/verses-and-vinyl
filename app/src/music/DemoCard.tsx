import { demoPrompt, newId } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { fetch as expoFetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { PauseIcon, PlayIcon, ShareIcon, TrashIcon } from '../ui/icons';
import { cardShadow, color, line, radius } from '../ui/theme';
import { demoStore, openDemo } from './deviceDemos';
import type { DemoInfo } from './demoStore';
import { useDemoPlayer } from './demoPlayer';
import { DEMO_ERRORS, LYRIA_MODELS, lyriaModel, makeDemo, priceText } from './lyria';
import { clockText, progress, seekAt, stepSeek } from './playerMath';
import { musicState, useMusic } from './useMusic';

type Phase = 'idle' | 'confirm' | 'making';

const clock = () => Date.now();

const sizeText = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
const whenText = (at: number) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * Song demos on the Sound tab (#183): the songwriter confirms the cost, then Lyria (through OpenRouter, with their
 * own key) makes a demo of the song. One confirmed tap sends one request; nothing retries by itself. Rendered only
 * when the Song demos switch is on and an OpenRouter key is saved. Keyed by song id, so a new song starts fresh.
 */
export function DemoCard({ song }: { song: Song }) {
  const { model } = useMusic();
  const m = lyriaModel(model);
  const [phase, setPhase] = useState<Phase>('idle');
  const [note, setNote] = useState<string | null>(null);
  const [demos, setDemos] = useState<DemoInfo[]>(() => safeList(song.id));
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const player = useDemoPlayer();
  const { playback } = player;
  // Leaving the song stops a demo that is still being made: nothing is saved.
  useEffect(() => () => abort.current?.abort(), []);

  const make = async () => {
    if (busy.current) return;
    busy.current = true;
    setPhase('making');
    setNote(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const key = await musicState.getKey();
      if (!key) {
        setNote('Save an OpenRouter key in Settings first.');
        return;
      }
      const g = globalThis as { __VV_E2E_FETCH__?: never };
      const fetchImpl = (Platform.OS === 'web' ? (g.__VV_E2E_FETCH__ ?? ((u: string, i: RequestInit) => fetch(u, i))) : expoFetch) as never;
      const result = await makeDemo({ key, model: m.id, prompt: demoPrompt(song), fetchImpl, signal: controller.signal });
      if (!result.ok) {
        setNote(DEMO_ERRORS[result.code]);
        return;
      }
      // Stop tapped (or the song closed) after the last byte came: still nothing is saved.
      if (controller.signal.aborted) {
        setNote(DEMO_ERRORS.cancelled);
        return;
      }
      demoStore.save(song.id, result.bytes, { id: newId(), at: clock(), model: m.id, mime: result.mime, ext: result.ext });
      setDemos(safeList(song.id));
      setNote('Demo ready.');
      AccessibilityInfo.announceForAccessibility('Demo ready');
    } catch {
      setNote('The demo could not be saved on this device.');
    } finally {
      busy.current = false;
      abort.current = null;
      setPhase('idle');
    }
  };

  const open = async (d: DemoInfo) => {
    try {
      await openDemo(d, song.title.trim() || 'Untitled song');
    } catch {
      setNote('Could not open the demo.');
    }
  };
  const remove = (d: DemoInfo) => {
    if (playback.current === d.id) player.stop();
    try {
      demoStore.remove(d);
    } catch {
      setNote('Could not delete the demo.');
    }
    setDemos(safeList(song.id));
  };

  return (
    <View style={styles.sec}>
      <View style={styles.sechd}>
        <Text style={styles.stag}>Demo</Text>
      </View>
      <View style={styles.card} testID="demo-card">
        {phase === 'idle' ? (
          <>
            <Pressable testID="demo-make" style={({ pressed }) => [styles.use, pressed && styles.pressed]} onPress={() => setPhase('confirm')} accessibilityRole="button">
              <Text style={styles.useText}>Make demo</Text>
            </Pressable>
            <Text style={styles.hint}>{`Lyria makes a demo from your lyrics, sound, instruments, key and tempo. You pick the model and see the price before anything is sent.`}</Text>
          </>
        ) : null}
        {phase === 'confirm' ? (
          <View testID="demo-confirm" style={styles.confirm}>
            <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Music model">
              {LYRIA_MODELS.map((x) => {
                const on = x.id === m.id;
                return (
                  <Pressable
                    key={x.id}
                    testID={`demo-model-${x.id}`}
                    style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && !on && styles.pressed]}
                    onPress={() => {
                      if (!musicState.setModel(x.id)) setNote('Could not save this setting.');
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    accessibilityLabel={`${x.name}, ${x.note}, ${priceText(x.price)}`}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{`${x.name} · ${priceText(x.price)}`}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.confirmText}>{`Make a demo with ${m.name} (${m.note.toLowerCase()})? It costs about ${priceText(m.price)} on your OpenRouter account. The app sends the song to OpenRouter, and OpenRouter sends it to Google.`}</Text>
            <View style={styles.buttons}>
              <Pressable testID="demo-go" style={({ pressed }) => [styles.use, pressed && styles.pressed]} onPress={() => void make()} accessibilityRole="button">
                <Text style={styles.useText}>{`Make it · ${priceText(m.price)}`}</Text>
              </Pressable>
              <Pressable testID="demo-cancel" style={({ pressed }) => [styles.use, styles.alt, pressed && styles.pressed]} onPress={() => setPhase('idle')} accessibilityRole="button">
                <Text style={[styles.useText, styles.altText]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {phase === 'making' ? (
          <View testID="demo-making" style={styles.making}>
            <ActivityIndicator color={color.pink} />
            <Text style={styles.confirmText}>Making the demo. This can take a minute or two. Stay on this screen.</Text>
            <Pressable testID="demo-stop" style={({ pressed }) => [styles.use, styles.alt, pressed && styles.pressed]} onPress={() => abort.current?.abort()} accessibilityRole="button">
              <Text style={[styles.useText, styles.altText]}>Stop</Text>
            </Pressable>
          </View>
        ) : null}
        {playback.error ? (
          <Text style={styles.note} testID="demo-play-error" accessibilityLiveRegion="polite">
            {playback.error}
          </Text>
        ) : null}
        {note ? (
          <Text style={styles.note} testID="demo-note" accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : null}
        {demos.map((d) => {
          const on = playback.current === d.id;
          const playing = on && playback.playing;
          const when = whenText(d.at);
          return (
            <View key={d.id} style={styles.item} testID="demo-row">
              <View style={styles.row}>
                <Pressable
                  testID="demo-play"
                  style={({ pressed }) => [styles.play, pressed && styles.pressed]}
                  onPress={() => player.toggle(d.id, demoStore.pathOf(d))}
                  accessibilityRole="button"
                  accessibilityLabel={`${playing ? 'Pause' : 'Play'} the demo from ${when}`}
                  hitSlop={2}
                >
                  {playing ? <PauseIcon color="#FFFFFF" /> : <PlayIcon color="#FFFFFF" />}
                </Pressable>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {when}
                  </Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>{`${lyriaModel(d.model).name} · ${sizeText(d.bytes)}`}</Text>
                </View>
                <Pressable testID="demo-open" style={({ pressed }) => [styles.bin, pressed && styles.pressed]} onPress={() => void open(d)} accessibilityRole="button" accessibilityLabel={`Share the demo from ${when}`}>
                  <ShareIcon color={color.ink} />
                </Pressable>
                <Pressable testID="demo-delete" style={({ pressed }) => [styles.bin, styles.binGap, pressed && styles.pressed]} onPress={() => remove(d)} accessibilityRole="button" accessibilityLabel={`Delete the demo from ${when}`} hitSlop={4}>
                  <TrashIcon color={color.muted} size={18} />
                </Pressable>
              </View>
              {on ? <SeekBar time={playback.time} duration={playback.duration} onSeek={player.seek} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** The position bar and the time. Tap the bar to jump there; screen readers swipe up or down to step 10 seconds. */
function SeekBar({ time, duration, onSeek }: { time: number; duration: number; onSeek: (seconds: number) => void }) {
  const [width, setWidth] = useState(0);
  const pct = `${Math.round(progress(time, duration) * 1000) / 10}%` as const;
  const total = duration > 0 ? clockText(duration) : '–:––';
  const label = `${clockText(time)} / ${total}`;
  const knobLeft = progress(time, duration) * Math.max(0, width - 16);
  return (
    <View style={styles.seek}>
      <Pressable
        testID="demo-bar"
        style={styles.track}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => onSeek(seekAt(tapX(e.nativeEvent), width, duration))}
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: duration > 0 ? `${clockText(time)} of ${total}` : 'Loading' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onSeek(stepSeek(time, e.nativeEvent.actionName === 'increment' ? 10 : -10, duration))}
      >
        <View style={styles.rail} pointerEvents="none">
          <View style={[styles.fill, { width: pct }]} />
        </View>
        <View style={[styles.knob, { left: knobLeft }]} pointerEvents="none" />
      </Pressable>
      <Text style={styles.time} testID="demo-time">
        {label}
      </Text>
    </View>
  );
}

/** Where on the bar the tap was. React Native gives `locationX`; the web test build gives `offsetX` on a click. */
function tapX(ev: { locationX?: number; offsetX?: number }): number {
  return Number.isFinite(ev.locationX) ? ev.locationX! : (ev.offsetX ?? 0);
}

function safeList(songId: string): DemoInfo[] {
  try {
    return demoStore.list(songId);
  } catch {
    return [];
  }
}

const styles = StyleSheet.create({
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', gap: 8, marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  stag: {
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    overflow: 'hidden',
    transform: [{ rotate: '-2deg' }],
    backgroundColor: color.otherBg,
    color: color.ink,
  },
  card: { backgroundColor: color.card, borderWidth: line.width, borderColor: line.color, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  use: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  useText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  alt: { backgroundColor: color.verseBg },
  altText: { color: color.verseInk },
  pressed: { opacity: 0.7 },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
  confirm: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center', backgroundColor: color.card },
  chipOn: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { fontSize: 14, fontWeight: '800', color: color.ink },
  chipTextOn: { color: '#FFFFFF' },
  confirmText: { fontSize: 15, lineHeight: 22, color: color.ink },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  making: { gap: 10, alignItems: 'flex-start' },
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
  item: { borderTopWidth: 1, borderTopColor: color.border, paddingTop: 8, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52 },
  play: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  seek: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  rail: { height: 6, borderRadius: 3, backgroundColor: color.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: color.pink },
  knob: { position: 'absolute', top: 14, width: 16, height: 16, borderRadius: 8, backgroundColor: color.ink },
  time: { fontSize: 13, fontWeight: '700', color: color.muted, fontVariant: ['tabular-nums'], minWidth: 78, textAlign: 'right' },
  rowText: { flex: 1, marginLeft: 6 },
  rowTitle: { fontSize: 14, fontWeight: '800', color: color.ink },
  rowMeta: { fontSize: 13, color: color.muted },
  binGap: { marginLeft: 8 },
  bin: { width: 40, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
