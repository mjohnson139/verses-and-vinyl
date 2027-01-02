import { displayTitle } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SUNO_MODEL } from '../../helper/settings';
import type { SongEntry } from '../../store/core';
import { color } from '../../ui/theme';
import { musicState } from '../useMusic';
import { sunoAuth } from './deviceSuno';
import { connectSuno, setConnectNote, useConnectNote, useSunoConnected } from './useSuno';

/** Connect or disconnect the songwriter's own Suno account (#242), in Settings under Song demos. */
export function SunoConnect({ songs, onOpenSound }: { songs: readonly SongEntry[]; onOpenSound: (songId: string) => void }) {
  const connected = useSunoConnected();
  const note = useConnectNote();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };
  const disconnect = async () => {
    try {
      await sunoAuth.disconnect();
      setConnectNote('Disconnected. Your songs stay in your Suno library.');
    } catch {
      setConnectNote('Could not remove the Suno sign-in from this device.');
    }
  };
  const recent = [...songs].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  return (
    <View style={styles.block} testID="suno-connect-block">
      <Text style={styles.lbl}>Suno</Text>
      <Text style={styles.small} testID="suno-state">
        {connected
          ? 'You are connected to your Suno account. Each Suno demo uses your Suno credits.'
          : 'Connect your own Suno account to make and play Suno songs here. You sign in on Suno’s page. The app never sees your password.'}
      </Text>
      {connected ? (
        <View style={styles.next} testID="suno-next">
          <Text style={styles.nextTitle}>Next: make a song</Text>
          <Text style={styles.nextText}>
            {recent.length ? 'Pick a song. It opens on its Sound tab. There, tap Make demo with Suno.' : 'Write a song first. Then open its Sound tab and tap Make demo with Suno.'}
          </Text>
          {recent.map((s) => (
            <Pressable
              key={s.id}
              testID="suno-next-song"
              style={({ pressed }) => [styles.song, pressed && styles.pressed]}
              onPress={() => {
                musicState.setModel(SUNO_MODEL);
                onOpenSound(s.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open ${displayTitle(s)} on its Sound tab`}
            >
              <Text style={styles.songText} numberOfLines={1}>
                {displayTitle(s)}
              </Text>
              <Text style={styles.songGo}>Open</Text>
            </Pressable>
          ))}
          {songs.length > recent.length ? <Text style={styles.nextText}>For another song, open it from My Songs and tap Sound.</Text> : null}
        </View>
      ) : null}
      <Pressable
        testID={connected ? 'suno-disconnect' : 'suno-connect'}
        style={({ pressed }) => [styles.button, !connected && styles.primary, busy && styles.off, pressed && styles.pressed]}
        onPress={() => void run(connected ? disconnect : connectSuno)}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: busy }}
      >
        <Text style={[styles.text, !connected && styles.primaryText]}>{connected ? 'Disconnect Suno' : 'Connect Suno'}</Text>
      </Pressable>
      {note ? (
        <Text style={styles.note} testID="suno-note" accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  lbl: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  small: { fontSize: 14, lineHeight: 20, color: color.muted },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', backgroundColor: color.card },
  primary: { backgroundColor: color.pink, borderColor: color.pink },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  text: { fontSize: 15, fontWeight: '800', color: color.ink },
  primaryText: { color: color.onAccent },
  next: { gap: 8, padding: 14, borderRadius: 14, backgroundColor: color.verseBg },
  nextTitle: { fontSize: 16, fontWeight: '800', color: color.ink },
  nextText: { fontSize: 14, lineHeight: 20, color: color.ink },
  song: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  songText: { flex: 1, fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  songGo: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
});
