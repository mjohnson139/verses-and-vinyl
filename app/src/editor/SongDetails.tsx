import { KEYS, bpmTag, keyTag, setBpm, setKey } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import type { TextStyle } from 'react-native';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLUMN, color } from '../ui/theme';

interface Props {
  song: Song;
  /** `edit` gets the latest song, so two quick edits never use a stale copy. */
  onChange: (edit: (latest: Song) => Song) => void;
}

// The prototype's `.tag` pill (prototype/index.html, line 31).
const TAG_INK = '#5E3B6E';
const TAG_BG = '#F7E4ED';

/** The key and tempo pills under the title, and the sheet that sets them. */
export function SongDetails({ song, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const stored = String(song.bpm ?? '');
  const key = keyTag(song);
  const bpm = bpmTag(song);

  const show = () => {
    setDraft(stored);
    setOpen(true);
  };
  const close = () => {
    setDraft(stored);
    setOpen(false);
  };
  const tag = (text: string, testID: string) => (
    <Pressable
      testID={testID}
      style={styles.tag}
      onPress={show}
      accessibilityRole="button"
      accessibilityLabel={`Key and tempo: ${text}`}
    >
      <Text style={styles.tagText}>{text}</Text>
    </Pressable>
  );

  return (
    <>
      <View style={styles.tags}>
        {key ? tag(key, 'key-tag') : null}
        {bpm ? tag(bpm, 'bpm-tag') : null}
        {!key && !bpm ? (
          <Pressable
            testID="details-open"
            style={[styles.tag, styles.quiet]}
            onPress={show}
            accessibilityRole="button"
            accessibilityLabel="Key and tempo"
          >
            <Text style={[styles.tagText, styles.quietText]}>Key & tempo</Text>
          </Pressable>
        ) : null}
      </View>
      <Modal
        visible={open}
        transparent
        animationType={Platform.OS === 'web' ? 'fade' : 'slide'}
        onRequestClose={close}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close details" testID="details-backdrop" />
          <View style={styles.sheet} testID="details-sheet">
            <Text style={styles.heading}>Details</Text>
            <Text style={styles.label}>Tempo</Text>
            <TextInput
              testID="bpm-input"
              style={styles.input}
              value={draft}
              onChangeText={(text) => {
                setDraft(text);
                onChange((latest) => setBpm(latest, text));
              }}
              onBlur={() => setDraft(stored)}
              keyboardType="number-pad"
              placeholder="bpm"
              placeholderTextColor={color.faint}
              maxLength={3}
              accessibilityLabel="Tempo"
            />
            <Text style={styles.label}>Key</Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              <Chip label="Not set" testID="key-option-none" checked={!song.key} onPress={() => onChange((s) => setKey(s, ''))} />
              {KEYS.map((k) => (
                <Chip key={k} label={k} testID={`key-option-${k}`} checked={song.key === k} onPress={() => onChange((s) => setKey(s, k))} />
              ))}
            </View>
            <Pressable testID="details-done" style={styles.done} onPress={close} accessibilityRole="button">
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Chip({ label, testID, checked, onPress }: { label: string; testID: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable
      testID={testID}
      style={[styles.chip, checked && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <Text style={[styles.chipText, checked && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  tag: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 999, backgroundColor: TAG_BG },
  tagText: { fontSize: 12, fontWeight: '700', color: TAG_INK },
  quiet: { backgroundColor: 'transparent', borderWidth: 2, borderColor: color.border, paddingHorizontal: 12 },
  quietText: { color: color.muted },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(42, 20, 56, 0.45)' },
  sheet: {
    width: '100%',
    maxWidth: COLUMN,
    alignSelf: 'center',
    backgroundColor: color.page,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: color.border,
    padding: 18,
    paddingBottom: 28,
  },
  heading: { fontSize: 22, fontWeight: '800', color: color.ink, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: color.muted, marginTop: 8, marginBottom: 6 },
  input: {
    ...noOutline,
    minHeight: 44,
    paddingHorizontal: 12,
    fontSize: 16,
    color: color.ink,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 14,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
  },
  chipOn: { backgroundColor: color.pink, borderColor: color.pink },
  chipText: { fontSize: 14, fontWeight: '700', color: color.ink },
  chipTextOn: { color: '#FFFFFF' },
  done: { minHeight: 48, marginTop: 18, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: color.pink },
  doneText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
});
