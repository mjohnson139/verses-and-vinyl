import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color } from '../../ui/theme';
import type { DemoInfo } from '../demoStore';
import { openWeb, sunoClient } from './deviceSuno';
import { balance, sunoMessage } from './sunoSongs';
import { keepOnDevice } from './useSuno';

type Step = 'idle' | 'busy' | 'ask';

/**
 * Under a Suno take that is not on this device: Keep, and Open in Suno (#242). Keep asks before it uses one of the
 * songwriter's Suno downloads, and only the confirmed tap uses it.
 */
export function SunoTakeActions({ demo }: { demo: DemoInfo }) {
  const [step, setStep] = useState<Step>('idle');
  const [note, setNote] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const suno = demo.suno!;
  // A ref, because two fast taps come before the next render.
  const busy = useRef(false);
  const keep = async (confirm: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setStep('busy');
    setNote(null);
    try {
      const result = await keepOnDevice(demo, confirm);
      if (result === 'ask' && !confirm) {
        setLeft((await balance(sunoClient).catch(() => null))?.downloads ?? null);
        setStep('ask');
        return;
      }
      if (result === 'later' || result === 'ask') setNote('Suno is still preparing the file. Tap Keep again in a minute.');
      setStep('idle');
    } catch (e) {
      setNote(sunoMessage(e));
      setStep('idle');
    } finally {
      busy.current = false;
    }
  };
  return (
    <View style={styles.block} testID="suno-actions">
      {step === 'ask' ? (
        <View style={styles.block} testID="suno-keep-ask" accessibilityLiveRegion="polite">
          <Text style={styles.text}>
            {`Keep this take on this device? It uses 1 of your Suno downloads.${left === null ? '' : ` You have ${left} left.`} You can then play it offline and share it.`}
          </Text>
          <View style={styles.row}>
            <Small testID="suno-keep-confirm" label="Keep · 1 download" primary onPress={() => void keep(true)} />
            <Small testID="suno-keep-cancel" label="Cancel" onPress={() => setStep('idle')} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          {suno.status === 'ready' ? <Small testID="suno-keep" label={step === 'busy' ? 'Keeping…' : 'Keep on this device'} disabled={step === 'busy'} onPress={() => void keep(false)} /> : null}
          {suno.url ? <Small testID="suno-open" label="Open in Suno" onPress={() => void openWeb(suno.url!).catch(() => setNote('Could not open Suno.'))} /> : null}
        </View>
      )}
      {note ? (
        <Text style={styles.note} testID="suno-take-note" accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

function Small({ label, onPress, testID, primary, disabled }: { label: string; onPress: () => void; testID: string; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.button, primary && styles.primary, (pressed || disabled) && styles.pressed]}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8, paddingBottom: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: color.ink },
  note: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: color.ink },
  button: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: color.verseBg },
  primary: { backgroundColor: color.ink },
  pressed: { opacity: 0.7 },
  buttonText: { fontSize: 14, fontWeight: '800', color: color.verseInk },
  primaryText: { color: '#FFFFFF' },
});
