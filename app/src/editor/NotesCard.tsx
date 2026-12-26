import { scaleNotes } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNotePlayer } from '../music/useNotePlayer';
import { color, radius } from '../ui/theme';
import { PlayScreen } from './PlayScreen';
import { soundStyles } from './soundStyles';

/** The Notes card on the Sound tab (#256): hear the song's scale, and open the play screen. It never changes the song. */
export function NotesCard({ song }: { song: Song }) {
  const player = useNotePlayer();
  const [open, setOpen] = useState(false);
  const hasKey = scaleNotes(song.key) !== null;
  const key = hasKey ? song.key! : 'C major';
  return (
    <View style={soundStyles.sec} testID="notes-card">
      <View style={soundStyles.sechd}>
        <Text style={soundStyles.stag}>Notes</Text>
      </View>
      <View style={soundStyles.card}>
        <View style={styles.buttons}>
          <Pressable
            testID="notes-play"
            style={({ pressed }) => [styles.button, pressed && soundStyles.pressed]}
            onPress={() => {
              Keyboard.dismiss();
              player.stopScale();
              setOpen(true);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.text}>Play a tune</Text>
          </Pressable>
          <Pressable testID="notes-scale" style={({ pressed }) => [styles.button, styles.alt, pressed && soundStyles.pressed]} onPress={() => player.scale(key)} accessibilityRole="button">
            <Text style={[styles.text, styles.altText]}>Hear the scale</Text>
          </Pressable>
        </View>
        <Text style={soundStyles.hint} testID="notes-hint">
          {hasKey ? `Find the tune for your words on large keys, in ${key}.` : 'Find the tune for your words on large keys. This song has no key, so the keys are in C major.'}
        </Text>
      </View>
      <PlayScreen open={open} song={song} songKey={key} onClose={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  button: { flexGrow: 1, minHeight: 48, paddingHorizontal: 14, borderRadius: radius.control, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, fontWeight: '800', color: color.onAccent },
  alt: { backgroundColor: color.verseBg },
  altText: { color: color.verseInk },
});
