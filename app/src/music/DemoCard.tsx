import { demoPrompt, demoSoundChanges, demoSoundOf, newId, songWithBand, sunoRequest } from '@verses-and-vinyl/domain';
import type { Band, DemoSound, Song } from '@verses-and-vinyl/domain';
import { fetch as expoFetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { cardShadow, color, line, radius } from '../ui/theme';
import { demoStore, openDemo } from './deviceDemos';
import { beforeOf } from './demoLibrary';
import type { DemoInfo } from './demoStore';
import { useDemoPlayer } from './demoPlayer';
import { costText, DEMO_ERRORS, makeDemo, modelsFor, priceText, usableModel } from './lyria';
import type { DemoResult } from './lyria';
import { LyriaPicker } from './LyriaPicker';
import { makeTestDemo, TEST_MODEL } from './testDemo';
import { DemoRow, whenText } from './DemoRow';
import { SUNO_MODEL } from '../helper/settings';
import { sunoClient } from './suno/deviceSuno';
import { playDemo } from './suno/playTake';
import { sunoJobs, useSunoJob } from './suno/deviceJobs';
import { JOB_MESSAGES } from './suno/sunoJobs';
import { balance } from './suno/sunoSongs';
import { useWatchTakes } from './suno/useSuno';
import { musicEnabled } from './musicState';
import { musicState, useMusic } from './useMusic';

type Phase = 'idle' | 'confirm' | 'making';

const clock = () => Date.now();
/** The card is near the top of the Sound tab, so a long list waits behind a button. */
const SHOWN = 4;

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
 * own key) or Suno (on their own account, #242) makes a demo of the song. One confirmed tap sends one request;
 * nothing retries by itself. Rendered only when the Song demos switch is on, and a key is saved or Suno is connected. Keyed by song id, so a new song starts fresh.
 */
export function DemoCard({ song, bands, onUse }: { song: Song; bands: Band[]; onUse?: (sound: DemoSound) => void }) {
  // The song with its band's players, for the prompt and the settings record. Never saved.
  const played = songWithBand(song, bands);
  const music = useMusic();
  const m = usableModel(music.model, music);
  const isSuno = m.id === SUNO_MODEL;
  const suno = sunoRequest(played);
  const [phase, setPhase] = useState<Phase>('idle');
  const [note, setNote] = useState<string | null>(null);
  const [demos, setDemos] = useState<DemoInfo[]>(() => safeList(song.id));
  const [credits, setCredits] = useState<number | null>(null);
  const job = useSunoJob(song.id);
  const [all, setAll] = useState(false);
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const player = useDemoPlayer();
  const { playback } = player;
  // Leaving the song stops a demo that is still being made: nothing is saved.
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => demoStore.subscribe(() => setDemos(safeList(song.id))), [song.id]);
  useWatchTakes(demos);
  // The credits left, before the songwriter confirms. Asking is free.
  const asking = phase === 'confirm' && isSuno;
  useEffect(() => {
    if (!asking) return;
    let on = true;
    balance(sunoClient).then(
      (b) => on && setCredits(b.credits),
      () => on && setCredits(null),
    );
    return () => {
      on = false;
    };
  }, [asking]);

  // The request goes on outside this card, so it is safe to leave the song.
  const runSuno = async (work: Promise<string | null>) => {
    setPhase('idle');
    setNote(null);
    const message = await work;
    setNote(message);
    if (!message) AccessibilityInfo.announceForAccessibility('Suno is making your takes');
  };

  const make = async () => {
    if (busy.current) return;
    busy.current = true;
    setPhase('making');
    setNote(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      // The settings at the time of the tap, so an edit while Lyria works does not change what the record says.
      const sound = demoSoundOf(played);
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

  const blocked = isSuno && suno.lyricsTooLong;
  const now = demoSoundOf(played);
  // Null when the song has these settings now, so the button is not a no-op; undefined when the song cannot change.
  const settingsAction = (d: DemoInfo) => {
    if (!onUse || !d.sound) return undefined;
    const s = d.sound;
    if (demoSoundChanges(now, s).length === 0) return null;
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
        {phase === 'idle' && !job ? (
          <>
            <Pressable testID="demo-make" style={({ pressed }) => [styles.use, pressed && styles.pressed]} onPress={() => setPhase('confirm')} accessibilityRole="button">
              <Text style={styles.useText}>{isSuno ? 'Make demo with Suno' : 'Make demo'}</Text>
            </Pressable>
            <Text style={styles.hint} testID="demo-hint">
              {musicEnabled(music)
                ? `${isSuno ? 'Suno' : 'Lyria'} makes a demo from your lyrics, sound, band, key and tempo. You pick the model and see the price before anything is sent.`
                : 'Connect Suno in Settings to play your Suno takes and to make new ones.'}
            </Text>
          </>
        ) : null}
        {phase === 'confirm' ? (
          <View testID="demo-confirm" style={styles.confirm}>
            <LyriaPicker
              models={modelsFor(music)}
              value={m.id}
              testPrefix="demo-model-"
              onPick={(id) => {
                if (!musicState.setModel(id)) setNote('Could not save this setting.');
              }}
            />
            <Text style={styles.confirmText}>
              {m.id === TEST_MODEL
                ? 'Make a free test demo? The app makes a short tune from your chords and tempo on this device. It sends nothing and costs nothing. Use it to test demos.'
                : isSuno
                  ? `Make 2 takes with Suno? It uses about 10 of your Suno credits.${credits === null ? '' : ` You have ${credits.toLocaleString('en-US')}.`} The app sends the title, lyrics, sound, band, key and tempo to Suno. The songs are saved in your Suno library.`
                  : `Make a demo with ${m.name} (${m.note.toLowerCase()})? It costs about ${priceText(m.price)} on your OpenRouter account. The app sends the song to OpenRouter, and OpenRouter sends it to Google.`}
            </Text>
            {isSuno && suno.request.instrumental && !song.instrumental ? <Text style={styles.confirmText} testID="demo-no-lyrics">This song has no lyrics yet, so Suno makes music with no singing.</Text> : null}
            {isSuno && suno.styleCut ? <Text style={styles.confirmText}>The sound and band are longer than Suno allows. The app leaves out the end of them.</Text> : null}
            {isSuno && suno.lyricsTooLong ? <Text style={styles.note} testID="demo-suno-too-long">The lyrics are longer than Suno allows (5,000 characters). Make them shorter to use Suno.</Text> : null}
            <View style={styles.buttons}>
              <Pressable testID="demo-go" style={({ pressed }) => [styles.use, pressed && styles.pressed, blocked && styles.off]} onPress={() => void (isSuno ? runSuno(sunoJobs.start(song.id, suno.request, demoSoundOf(played))) : make())} disabled={blocked} accessibilityRole="button" accessibilityState={{ disabled: blocked }}>
                <Text style={styles.useText}>{`Make it · ${costText(m)}`}</Text>
              </Pressable>
              <Pressable testID="demo-cancel" style={({ pressed }) => [styles.use, styles.alt, pressed && styles.pressed]} onPress={() => setPhase('idle')} accessibilityRole="button">
                <Text style={[styles.useText, styles.altText]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {phase === 'making' || job === 'sending' ? (
          <View testID="demo-making" style={styles.making}>
            <ActivityIndicator color={color.pink} />
            <Text style={styles.confirmText}>{job === 'sending' ? 'Sending the song to Suno.' : m.id === TEST_MODEL ? 'Making the test demo.' : 'Making the demo. This can take a minute or two. Stay on this screen.'}</Text>
            {/* A request that Suno has cannot be taken back, so there is no Stop for it. */}
            {job === 'sending' ? null : <Pressable testID="demo-stop" style={({ pressed }) => [styles.use, styles.alt, pressed && styles.pressed]} onPress={() => abort.current?.abort()} accessibilityRole="button">
              <Text style={[styles.useText, styles.altText]}>Stop</Text>
            </Pressable>}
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
        {demos.some((d) => d.suno?.status === 'making') ? (
          <Text style={styles.hint} testID="demo-suno-making">
            Suno is making your takes. You can play them here in a minute or two. You can leave this song.
          </Text>
        ) : null}
        {job === 'unknown' && phase !== 'making' ? (
          <View style={styles.confirm} testID="demo-suno-unknown">
            {note ? null : <Text style={styles.note}>{JOB_MESSAGES.unknown}</Text>}
            <View style={styles.buttons}>
              <Pressable testID="demo-suno-check" style={({ pressed }) => [styles.use, pressed && styles.pressed]} onPress={() => void runSuno(sunoJobs.check(song.id))} accessibilityRole="button">
                <Text style={styles.useText}>Check again</Text>
              </Pressable>
              <Pressable testID="demo-suno-forget" style={({ pressed }) => [styles.use, styles.alt, pressed && styles.pressed]} onPress={() => { sunoJobs.forget(song.id); setNote('If Suno made the song, it is in your Suno library.'); }} accessibilityRole="button">
                <Text style={[styles.useText, styles.altText]}>Do not check</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {(all ? demos : demos.slice(0, SHOWN)).map((d, i) => (
          <DemoRow key={d.id} demo={d} before={beforeOf(demos, i)} onUse={settingsAction(d)} player={player} onPlay={() => void playDemo(player, d, demoStore.pathOf(d)).then((n) => n && setNote(n))} onShare={() => void open(d)} onDelete={() => remove(d)} />
        ))}
        {!all && demos.length > SHOWN ? (
          <Pressable testID="demo-show-all" style={({ pressed }) => [styles.use, styles.alt, pressed && styles.pressed]} onPress={() => setAll(true)} accessibilityRole="button">
            <Text style={[styles.useText, styles.altText]}>{`Show all ${demos.length} demos`}</Text>
          </Pressable>
        ) : null}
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
  off: { opacity: 0.45 },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
  confirm: { gap: 10 },
  confirmText: { fontSize: 15, lineHeight: 22, color: color.ink },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  making: { gap: 10, alignItems: 'flex-start' },
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
});
