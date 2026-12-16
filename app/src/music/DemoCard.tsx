import { demoPrompt, newId } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { fetch as expoFetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { TrashIcon } from '../ui/icons';
import { cardShadow, color, line, radius } from '../ui/theme';
import { demoStore, openDemo } from './deviceDemos';
import type { DemoInfo } from './demoStore';
import { DEMO_ERRORS, lyriaModel, makeDemo, priceText } from './lyria';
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
            <Text style={styles.hint}>{`${m.name} makes a demo from your lyrics, sound, instruments, key and tempo. ${m.note}. About ${priceText(m.price)} on your OpenRouter account. Change the model in Settings.`}</Text>
          </>
        ) : null}
        {phase === 'confirm' ? (
          <View testID="demo-confirm" style={styles.confirm}>
            <Text style={styles.confirmText}>{`Make a demo with ${m.name}? It costs about ${priceText(m.price)} on your OpenRouter account. The app sends the song to OpenRouter, and OpenRouter sends it to Google.`}</Text>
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
        {note ? (
          <Text style={styles.note} testID="demo-note" accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : null}
        {demos.map((d) => (
          <View key={d.id} style={styles.row} testID="demo-row">
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {`Demo · ${whenText(d.at)}`}
              </Text>
              <Text style={styles.rowMeta} numberOfLines={1}>{`${lyriaModel(d.model).name} · ${sizeText(d.bytes)}`}</Text>
            </View>
            <Pressable testID="demo-open" style={({ pressed }) => [styles.small, pressed && styles.pressed]} onPress={() => void open(d)} accessibilityRole="button" accessibilityLabel={`Play or share the demo from ${whenText(d.at)}`}>
              <Text style={styles.smallText}>Play</Text>
            </Pressable>
            <Pressable testID="demo-delete" style={({ pressed }) => [styles.bin, pressed && styles.pressed]} onPress={() => remove(d)} accessibilityRole="button" accessibilityLabel={`Delete the demo from ${whenText(d.at)}`} hitSlop={4}>
              <TrashIcon color={color.muted} size={18} />
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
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
  confirmText: { fontSize: 15, lineHeight: 22, color: color.ink },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  making: { gap: 10, alignItems: 'flex-start' },
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderTopWidth: 1, borderTopColor: color.border, paddingTop: 8 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '800', color: color.ink },
  rowMeta: { fontSize: 13, color: color.muted },
  small: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: 14, fontWeight: '800', color: color.ink },
  bin: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
