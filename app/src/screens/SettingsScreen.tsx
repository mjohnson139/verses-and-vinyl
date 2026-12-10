import { useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { KEY_TEST_MESSAGES, testAnthropicKey } from '../helper/anthropic';
import { helperState, useHelper } from '../helper/useHelper';
import { TextField } from '../ui/TextField';
import { COLUMN, color } from '../ui/theme';

/** The saved key as the field shows it: dots, then its last 4 characters. */
export const maskedKey = (tail: string) => `••••••••${tail}`;

const SENDS_LINE = 'When it is on, the app sends a song and your key to Anthropic only when you ask the helper.';

/** Settings: the song helper's switch and the songwriter's own Anthropic key. */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { enabled, keyTail } = useHelper();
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
      setNote(saved ? 'Key saved' : 'This does not look like an Anthropic key.');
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
      const result = await testAnthropicKey(key, { browser: Platform.OS === 'web' });
      setTesting(false);
      const now = helperState.getSnapshot();
      if (run !== testRun.current || !now.enabled || now.keyTail !== before) return setNote(null);
      setNote(KEY_TEST_MESSAGES[result]);
    } catch {
      setTesting(false);
      setNote('Could not read the key.');
    }
  };

  return (
    <View style={styles.page} testID="settings">
      <ScrollView contentContainerStyle={styles.column} keyboardShouldPersistTaps="handled">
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
          <Text style={styles.small}>{SENDS_LINE}</Text>

          {enabled ? (
            <View style={styles.keyBlock}>
              <Text style={styles.lbl}>Anthropic key</Text>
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
                  accessibilityLabel={keyTail ? `Anthropic key, saved, ends in ${keyTail}` : 'Anthropic key'}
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
      </ScrollView>
    </View>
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
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
});
