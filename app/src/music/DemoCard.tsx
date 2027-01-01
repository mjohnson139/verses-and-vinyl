import { demoPrompt, demoSoundChanges, demoSoundOf, newId, songWithBand } from '@verses-and-vinyl/domain';
import type { Band, DemoSound, Song } from '@verses-and-vinyl/domain';
import { picksBandAgain } from './demoSettings';
import { fetch as expoFetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { cardShadow, color, line, radius } from '../ui/theme';
import { demoStore, openDemo } from './deviceDemos';
import type { DemoInfo } from './demoStore';
import { useDemoPlayer } from './demoPlayer';
import { DEMO_ERRORS, lyriaModel, makeDemo, priceText } from './lyria';
import type { DemoResult } from './lyria';
import { LyriaPicker } from './LyriaPicker';
import { makeTestDemo, TEST_MODEL } from './testDemo';
import { DemoRow, whenText } from './DemoRow';
import { musicState, useMusic } from './useMusic';

type Phase = 'idle' | 'confirm' | 'making';

const clock = () => Date.now();

/**
 * The free test demo (#229): wait a moment, so the songwriter sees the making step and can tap Stop, then make the
 * tune on the device. Nothing is sent.
 */
async function testDemo(song: Song, signal: AbortSignal) {
  await new Promise<void>((done) => {
    const t = setTimeout(done, 1500);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      done();
    });
  });
  if (signal.aborted) return { ok: false as const, code: 'cancelled' as const };
  return { ok: true as const, bytes: makeTestDemo(song), mime: 'audio/wav', ext: 'wav', text: '' };
}

/**
 * Song demos on the Sound tab (#183): the songwriter confirms the cost, then Lyria (through OpenRouter, with their
 * own key) makes a demo of the song. One confirmed tap sends one request; nothing retries by itself. Rendered only
 * when the Song demos switch is on and an OpenRouter key is saved. Keyed by song id, so a new song starts fresh.
 */
export function DemoCard({ song, bands, onUse }: { song: Song; bands: Band[]; onUse?: (sound: DemoSound) => void }) {
  // The song with its band's players, for the prompt and the settings record. Never saved.
  const played = songWithBand(song, bands);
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
      // The settings at the time of the tap, so an edit while Lyria works does not change what the record says.
      const sound = demoSoundOf(played, bands);
      const test = m.id === TEST_MODEL;
      let result: DemoResult;
      if (test) {
        result = await testDemo(song, controller.signal);
      } else {
        const key = await musicState.getKey();
        if (!key) {
          setNote('Save an OpenRouter key in Settings first.');
          return;
        }
        const g = globalThis as { __VV_E2E_FETCH__?: never };
        const fetchImpl = (Platform.OS === 'web' ? (g.__VV_E2E_FETCH__ ?? ((u: string, i: RequestInit) => fetch(u, i))) : expoFetch) as never;
        result = await makeDemo({ key, model: m.id, prompt: demoPrompt(played), fetchImpl, signal: controller.signal });
      }
      if (!result.ok) {
        setNote(result.code === 'cancelled' && test ? 'Stopped. Nothing was saved.' : DEMO_ERRORS[result.code]);
        return;
      }
      // Stop tapped (or the song closed) after the last byte came: still nothing is saved.
      if (controller.signal.aborted) {
        setNote(test ? 'Stopped. Nothing was saved.' : DEMO_ERRORS.cancelled);
        return;
      }
      demoStore.save(song.id, result.bytes, { id: newId(), at: clock(), model: m.id, mime: result.mime, ext: result.ext, sound });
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

  const now = demoSoundOf(played, bands);
  // Null when the song has these settings now, so the button is not a no-op; undefined when the song cannot change.
  const settingsAction = (d: DemoInfo) => {
    if (!onUse || !d.sound) return undefined;
    const s = d.sound;
    if (demoSoundChanges(now, s).length === 0 && !picksBandAgain(song, s, bands)) return null;
    return () => {
      onUse(s);
      setNote(`You used the settings of the demo from ${whenText(d.at)}. To go back, tap Undo.`);
      AccessibilityInfo.announceForAccessibility('Settings are in the song');
    };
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
            <Text style={styles.hint}>{`Lyria makes a demo from your lyrics, sound, band, key and tempo. You pick the model and see the price before anything is sent.`}</Text>
          </>
        ) : null}
        {phase === 'confirm' ? (
          <View testID="demo-confirm" style={styles.confirm}>
            <LyriaPicker
              value={m.id}
              testPrefix="demo-model-"
              onPick={(id) => {
                if (!musicState.setModel(id)) setNote('Could not save this setting.');
              }}
            />
            <Text style={styles.confirmText}>
              {m.id === TEST_MODEL
                ? 'Make a free test demo? The app makes a short tune from your chords and tempo on this device. It sends nothing and costs nothing. Use it to test demos.'
                : `Make a demo with ${m.name} (${m.note.toLowerCase()})? It costs about ${priceText(m.price)} on your OpenRouter account. The app sends the song to OpenRouter, and OpenRouter sends it to Google.`}
            </Text>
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
            <Text style={styles.confirmText}>{m.id === TEST_MODEL ? 'Making the test demo.' : 'Making the demo. This can take a minute or two. Stay on this screen.'}</Text>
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
        {demos.map((d, i) => (
          <DemoRow key={d.id} demo={d} before={demos[i + 1]} onUse={settingsAction(d)} player={player} uri={demoStore.pathOf(d)} onShare={() => void open(d)} onDelete={() => remove(d)} />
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
});
