import { useRef, useState } from 'react';
import { Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { KEY_TEST_MESSAGES, testAnthropicKey } from '../helper/anthropic';
import { ModelPicker } from '../helper/ModelPicker';
import { loadModels, OPENROUTER_KEY_TEST_MESSAGES, testOpenRouterKey } from '../helper/openRouter';
import type { OrModel } from '../helper/openRouter';
import type { Provider } from '../helper/settings';
import { helperState, useHelper } from '../helper/useHelper';
import { LyriaPicker } from '../music/LyriaPicker';
import { modelsFor, usableModel } from '../music/lyria';
import { musicEnabled } from '../music/musicState';
import type { SongEntry } from '../store/core';
import { SunoConnect } from '../music/suno/SunoConnect';
import { musicState, useMusic } from '../music/useMusic';
import { TextField } from '../ui/TextField';
import { COLUMN, color } from '../ui/theme';

/**
 * The page where the songwriter makes a key, for each provider. A tap opens it in the browser.
 * The app sends nothing there: the browser opens the page, and the songwriter signs in there.
 */
export const KEY_PAGES: Record<Provider, string> = {
  anthropic: 'https://console.anthropic.com/settings/keys',
  openrouter: 'https://openrouter.ai/settings/keys',
};

/** The saved key as the field shows it: dots, then its last 4 characters. */
export const maskedKey = (tail: string) => `••••••••${tail}`;

const PROVIDER_NAME: Record<Provider, string> = { anthropic: 'Anthropic', openrouter: 'OpenRouter' };

const BANDS_SENT = 'For each band, it sends the name, the players and the songs that use it.';

/** What the app sends, and where, for each provider (epic #162 R6). */
export const SENDS_LINE: Record<Provider, string> = {
  anthropic: `When it is on, the app sends a song, your bands and your key to Anthropic only when you ask the helper. ${BANDS_SENT}`,
  openrouter:
    `When it is on, the app sends a song, your bands and your key to OpenRouter only when you ask the helper. ${BANDS_SENT} OpenRouter sends the song and the bands on to the company that runs the model you pick.`,
};

type Picker = { open: boolean; models: OrModel[]; loading: boolean; failed: boolean };

/** Settings: the song helper's switch, its provider (Anthropic or OpenRouter), the songwriter's own key, and the OpenRouter model. */
export function SettingsScreen({ onBack, songs, onOpenSound }: { onBack: () => void; songs: readonly SongEntry[]; onOpenSound: (songId: string) => void }) {
  const { enabled, keyTail, provider, model } = useHelper();
  const music = useMusic();
  // With no key and no Suno yet, the list shows the Lyria models, to pick one before the key.
  const shown = musicEnabled(music) ? music : { hasKey: true, suno: false };
  const [musicNote, setMusicNote] = useState<string | null>(null);
  const providerName = PROVIDER_NAME[provider];
  const [picker, setPicker] = useState<Picker>({ open: false, models: [], loading: false, failed: false });
  // The model's name once the list is loaded; its id ("openai/gpt-5.6-terra") before that.
  const shownModel = model ? (picker.models.find((m) => m.id === model)?.name ?? model) : null;
  const load = async () => {
    setPicker((p) => ({ ...p, open: true, loading: true, failed: false }));
    const g = globalThis as { __VV_E2E_FETCH__?: (url: string) => Promise<Response> };
    // The web build is for tests only: a test gives its own fetch, so nothing leaves the page.
    const models = await loadModels(Platform.OS === 'web' && g.__VV_E2E_FETCH__ ? g.__VV_E2E_FETCH__ : undefined);
    setPicker((p) => ({ ...p, loading: false, failed: models === null, models: models ?? [] }));
  };
  const pickProvider = (next: Provider) => {
    if (next === provider) return;
    testRun.current++;
    setTesting(false);
    setDraft('');
    setNote(helperState.setProvider(next) ? null : 'Could not save this setting.');
  };
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  // A saved key shows masked, and the field is locked (owner, 2026-12-10). To change the key, remove it first.
  const showMask = !!keyTail;
  // A slow answer for an old key, or after the switch went off, is dropped.
  const testRun = useRef(0);

  const save = async () => {
    try {
      const saved = await helperState.saveKey(draft);
      if (saved) {
        setDraft('');
        // On iOS a tap on Save leaves the field focused; closing the keyboard shows the masked key at once.
        Keyboard.dismiss();
      }
      setNote(saved ? 'Key saved' : `This does not look like an ${providerName} key.`);
    } catch {
      setNote('Could not save the key.');
    }
  };
  const remove = async () => {
    // A key test that is still out is dropped, and nothing typed stays in the field.
    testRun.current++;
    setTesting(false);
    setDraft('');
    try {
      await helperState.removeKey();
      setNote('Key removed');
    } catch {
      setNote('Could not remove the key.');
    }
  };
  const test = async () => {
    if (testing) return;
    const run = ++testRun.current;
    const before = helperState.getSnapshot().keyTail;
    try {
      const key = await helperState.getKey();
      if (!key) return;
      setTesting(true);
      setNote('Testing…');
      const forProvider = provider;
      const g = globalThis as { __VV_E2E_FETCH__?: never };
      const result =
        forProvider === 'openrouter'
          ? await testOpenRouterKey(key, Platform.OS === 'web' && g.__VV_E2E_FETCH__ ? g.__VV_E2E_FETCH__ : undefined)
          : await testAnthropicKey(key, { browser: Platform.OS === 'web' });
      setTesting(false);
      const now = helperState.getSnapshot();
      if (run !== testRun.current || !now.enabled || now.keyTail !== before || now.provider !== forProvider) return setNote(null);
      setNote((forProvider === 'openrouter' ? OPENROUTER_KEY_TEST_MESSAGES : KEY_TEST_MESSAGES)[result]);
    } catch {
      setTesting(false);
      setNote('Could not read the key.');
    }
  };

  return (
    <View style={styles.page} testID="settings">
      <ScrollView
        contentContainerStyle={styles.column}
        keyboardShouldPersistTaps="handled"
        // iOS: when the key field gets focus, the page scrolls so the keyboard does not cover it (owner, 2026-12-14).
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
      >
        <Pressable style={({ pressed }) => [styles.backRow, pressed && styles.pressed]} onPress={onBack} testID="settings-back" accessibilityRole="button" accessibilityLabel="Back to My Songs">
          <Text style={styles.backText}>‹</Text>
          <Text style={styles.crumb}>My Songs</Text>
        </Pressable>
        <Text style={styles.h1} accessibilityRole="header">
          Settings
        </Text>

        <View style={styles.card}>
          <View style={styles.switchRow}>
            <Text style={styles.cardTitle}>Song helper</Text>
            <Switch
              testID="helper-switch"
              value={enabled}
              onValueChange={(on) => {
                testRun.current++;
                setNote(helperState.setEnabled(on) ? null : 'Could not save this setting.');
              }}
              trackColor={{ false: color.switchOff, true: color.pink }}
              ios_backgroundColor={color.switchOff}
              thumbColor="#FFFFFF"
              // React Native Web ignores thumbColor and trackColor.true when on; it needs its own props.
              {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF', activeTrackColor: color.pink } : {})}
              accessibilityLabel="Song helper"
            />
          </View>
          <Text style={styles.small} testID="helper-sends">
            {SENDS_LINE[provider]}
          </Text>

          {enabled ? (
            <View style={styles.keyBlock}>
              <Text style={styles.lbl}>AI provider</Text>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {(['anthropic', 'openrouter'] as const).map((p) => (
                  <Pressable
                    key={p}
                    style={({ pressed }) => [styles.chip, p === provider && styles.chipOn, pressed && p !== provider && styles.pressed]}
                    onPress={() => pickProvider(p)}
                    testID={`provider-${p}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: p === provider }}
                    aria-checked={p === provider}
                  >
                    <Text style={[styles.chipText, p === provider && styles.chipTextOn]}>{PROVIDER_NAME[p]}</Text>
                  </Pressable>
                ))}
              </View>
              {provider === 'openrouter' ? (
                <>
                  <Text style={styles.lbl}>Model</Text>
                  <Pressable
                    style={({ pressed }) => [styles.modelButton, pressed && styles.pressed]}
                    onPress={() => void load()}
                    testID="model-picker-open"
                    accessibilityRole="button"
                    accessibilityLabel={shownModel ? `Model, ${shownModel}. Change` : 'Pick a model'}
                  >
                    <Text style={[styles.modelText, !shownModel && styles.modelNone]} numberOfLines={1} testID="model-current">
                      {shownModel ?? 'Pick a model'}
                    </Text>
                    <Text style={styles.modelChange}>{shownModel ? 'Change' : 'Pick'}</Text>
                  </Pressable>
                  <Text style={styles.small}>Models cost different amounts. OpenRouter charges your account for each ask.</Text>
                </>
              ) : null}
              <Text style={styles.lbl}>{`${providerName} key`}</Text>
              <View>
                <TextField
                  testID="helper-key"
                  value={draft}
                  onChangeText={setDraft}
                  editable={!showMask}
                  accessibilityState={{ disabled: showMask }}
                  // The masked key covers the field when a key is saved, so the hint shows only with no key.
                  placeholder={showMask ? '' : 'Paste your key'}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  accessibilityLabel={keyTail ? `${providerName} key, saved, ends in ${keyTail}` : `${providerName} key`}
                />
                {showMask ? (
                  // Only the last 4 characters: the key itself never leaves the key store for the screen.
                  <View style={styles.mask} pointerEvents="none">
                    <Text style={styles.maskText} testID="helper-key-tail" numberOfLines={1}>
                      {maskedKey(keyTail)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.small}>{keyTail ? 'Your key stays on this device. To use a different key, remove this key first.' : 'Your key stays on this device.'}</Text>
              {keyTail ? null : (
                <Pressable
                  onPress={() => void Linking.openURL(KEY_PAGES[provider]).catch(() => setNote('Could not open the key page.'))}
                  accessibilityRole="link"
                  accessibilityHint={`Opens the ${providerName} key page in your browser`}
                  testID="helper-key-get"
                  hitSlop={8}
                  style={styles.getKey}
                >
                  <Text style={styles.getKeyText}>{`Get an ${providerName} key`}</Text>
                </Pressable>
              )}
              <View style={styles.buttons}>
                <Button label="Save" onPress={() => void save()} testID="helper-key-save" disabled={!!keyTail || !draft.trim()} primary />
                <Button label="Test" onPress={() => void test()} testID="helper-key-test" disabled={!keyTail || testing} />
                <Button label="Remove key" onPress={() => void remove()} testID="helper-key-remove" disabled={!keyTail} />
              </View>
              {note ? (
                <Text style={styles.note} testID="helper-note" accessibilityLiveRegion="polite">
                  {note}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={[styles.card, styles.cardGap]} testID="music-settings">
          <View style={styles.switchRow}>
            <Text style={styles.cardTitle}>Song demos</Text>
            <Switch
              testID="music-switch"
              value={music.enabled}
              onValueChange={(on) => setMusicNote(musicState.setEnabled(on) ? null : 'Could not save this setting.')}
              trackColor={{ false: color.switchOff, true: color.pink }}
              ios_backgroundColor={color.switchOff}
              thumbColor="#FFFFFF"
              {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF', activeTrackColor: color.pink } : {})}
              accessibilityLabel="Song demos"
            />
          </View>
          <Text style={styles.small} testID="music-sends">
            When it is on, the Sound tab can make a demo of a song with Google Lyria or Suno. For Lyria, the app sends the song and your OpenRouter key to OpenRouter only when you tap Make demo. OpenRouter sends the song on to Google. For Suno, the app sends the song to your own Suno account only when you tap Make demo. You play demos in the app.
          </Text>
          {music.enabled ? (
            <View style={styles.keyBlock}>
              <SunoConnect songs={songs} onOpenSound={onOpenSound} />
              <MusicKey hasKey={music.hasKey} suno={music.suno} />
              <Text style={styles.lbl}>Music model</Text>
              <LyriaPicker models={modelsFor(shown)} value={usableModel(music.model, shown).id} testPrefix="music-model-" onPick={(id) => setMusicNote(musicState.setModel(id) ? null : 'Could not save this setting.')} />
              <Text style={styles.small}>OpenRouter charges your account for each Lyria demo. Suno uses your Suno credits. You can also pick the model on the demo card.</Text>
              {musicNote ? <Text style={styles.note}>{musicNote}</Text> : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
      <ModelPicker
        visible={picker.open}
        models={picker.models}
        loading={picker.loading}
        failed={picker.failed}
        selected={model}
        onRetry={() => void load()}
        onClose={() => setPicker((p) => ({ ...p, open: false }))}
        onPick={(m) => {
          setNote(helperState.setModel(m.id) ? null : 'Could not save this setting.');
          setPicker((p) => ({ ...p, open: false }));
        }}
      />
    </View>
  );
}

/**
 * The OpenRouter key for song demos (#186). It is the same key the song helper uses with OpenRouter, saved in the
 * key store. The songwriter can save it here with the helper off.
 */
function MusicKey({ hasKey, suno }: { hasKey: boolean; suno: boolean }) {
  useHelper(); // Re-render when a key is saved or removed in either card.
  const tail = helperState.keyTailFor('openrouter');
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const saved = hasKey || !!tail;
  const save = async () => {
    try {
      const ok = await helperState.saveKey(draft, 'openrouter');
      if (ok) {
        setDraft('');
        Keyboard.dismiss();
      }
      setNote(ok ? 'Key saved' : 'This does not look like an OpenRouter key.');
    } catch {
      setNote('Could not save the key.');
    }
  };
  const remove = async () => {
    setDraft('');
    try {
      await helperState.removeKey('openrouter');
      setNote('Key removed');
    } catch {
      setNote('Could not remove the key.');
    }
  };
  return (
    <>
      {saved || suno ? null : (
        <Text style={styles.note} testID="music-needs-key">
          Lyria demos use your OpenRouter key. Paste it here. The song helper can stay off.
        </Text>
      )}
      <Text style={styles.lbl}>OpenRouter key</Text>
      <View>
        <TextField
          testID="music-key"
          value={draft}
          onChangeText={setDraft}
          editable={!saved}
          accessibilityState={{ disabled: saved }}
          placeholder={saved ? '' : 'Paste your key'}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          accessibilityLabel={tail ? `OpenRouter key, saved, ends in ${tail}` : 'OpenRouter key'}
        />
        {saved ? (
          <View style={styles.mask} pointerEvents="none">
            <Text style={styles.maskText} testID="music-key-tail" numberOfLines={1}>
              {maskedKey(tail ?? '')}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.small}>Your key stays on this device. The song helper uses the same key when you pick OpenRouter.</Text>
      {saved ? null : (
        <Pressable
          onPress={() => void Linking.openURL(KEY_PAGES.openrouter).catch(() => setNote('Could not open the key page.'))}
          accessibilityRole="link"
          accessibilityHint="Opens the OpenRouter key page in your browser"
          testID="music-key-get"
          hitSlop={8}
          style={styles.getKey}
        >
          <Text style={styles.getKeyText}>Get an OpenRouter key</Text>
        </Pressable>
      )}
      <View style={styles.buttons}>
        <Button label="Save" onPress={() => void save()} testID="music-key-save" disabled={saved || !draft.trim()} primary />
        <Button label="Remove key" onPress={() => void remove()} testID="music-key-remove" disabled={!saved} />
      </View>
      {note ? (
        <Text style={styles.note} testID="music-key-note" accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </>
  );
}

function Button({ label, onPress, testID, disabled, primary }: { label: string; onPress: () => void; testID: string; disabled?: boolean; primary?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, primary && styles.buttonPrimary, disabled && styles.buttonOff, pressed && !disabled && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={[styles.buttonText, primary && styles.buttonTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', paddingTop: 18, paddingHorizontal: 18, paddingBottom: 120 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  backText: { fontSize: 28, lineHeight: 30, color: color.pink, fontWeight: '700' },
  crumb: { fontSize: 16, fontWeight: '700', color: color.pink },
  pressed: { backgroundColor: color.pressed },
  h1: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -0.8, color: color.ink, marginTop: 8, marginBottom: 22 },
  card: {
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 22,
    padding: 18,
    gap: 10,
    shadowColor: color.shadow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  cardGap: { marginTop: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardTitle: { fontSize: 20, fontWeight: '800', color: color.ink },
  small: { fontSize: 14, lineHeight: 20, color: color.muted },
  keyBlock: { gap: 10, marginTop: 8 },
  lbl: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  // Lies over the field, inside its border and side padding (ui/TextField.tsx: height 44, border 2, padding 14).
  mask: { position: 'absolute', top: 0, bottom: 0, left: 16, right: 16, justifyContent: 'center' },
  maskText: { fontSize: 16, color: color.ink, letterSpacing: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center', backgroundColor: color.card },
  buttonPrimary: { backgroundColor: color.pink, borderColor: color.pink },
  buttonOff: { opacity: 0.45 },
  buttonText: { fontSize: 15, fontWeight: '800', color: color.ink },
  buttonTextPrimary: { color: color.onAccent },
  getKey: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  getKeyText: { fontSize: 15, fontWeight: '800', color: color.pink, textDecorationLine: 'underline' },
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center', backgroundColor: color.card },
  chipOn: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { fontSize: 15, fontWeight: '800', color: color.ink },
  chipTextOn: { color: '#FFFFFF' },
  modelButton: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderColor: color.border, backgroundColor: color.card },
  modelText: { flex: 1, fontSize: 16, fontWeight: '700', color: color.ink },
  modelNone: { color: color.faint },
  modelChange: { fontSize: 15, fontWeight: '800', color: color.pink },
});
