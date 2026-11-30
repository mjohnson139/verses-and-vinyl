import { sectionText, setSectionText, touch } from '@verses-and-vinyl/domain';
import type { SectionKind, Song } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import type { TextStyle } from 'react-native';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { SaveStatus } from '../library/autosave';
import { COLUMN, color } from '../ui/theme';

interface Props {
  initial: Song;
  status: SaveStatus;
  /** Every committed change, already stamped with `touch`. */
  onChange: (song: Song) => void;
  onBack: (song: Song) => void;
}

const SAVE_TEXT: Record<SaveStatus, string> = {
  saving: 'Saving…',
  saved: 'Saved on this device',
  error: "Couldn't save. Will retry",
};

const TAG: Record<SectionKind, [string, string]> = {
  verse: [color.verseBg, color.verseInk],
  chorus: [color.chorusBg, color.chorusInk],
  bridge: [color.bridgeBg, color.bridgeInk],
  intro: [color.otherBg, color.ink],
  outro: [color.otherBg, color.ink],
  custom: [color.otherBg, color.ink],
};

/**
 * The plain Phase 1 editor: the title, then one wrapping text field per
 * section in play order. The real line-by-line editor with chords is Phase 2.
 */
export function EditorScreen({ initial, status, onChange, onBack }: Props) {
  const [song, setSong] = useState(initial);
  const commit = (next: Song) => {
    const stamped = touch(next, Date.now());
    setSong(stamped);
    onChange(stamped);
  };
  const isNew = !initial.title && Object.values(initial.sections).every((s) => s.lines.every((l) => !l.text));

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="editor">
      <View style={styles.hdr}>
        <View style={[styles.column, styles.padded, styles.row]}>
          <Pressable style={styles.back} onPress={() => onBack(song)} testID="back" accessibilityRole="button" accessibilityLabel="Back to My Songs">
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Text style={styles.crumb}>My Songs</Text>
        </View>
        <View style={[styles.column, styles.padded]}>
          <TextInput
            testID="song-title"
            style={styles.title}
            value={song.title}
            onChangeText={(title) => commit({ ...song, title })}
            placeholder="Name your song"
            placeholderTextColor={color.faint}
            accessibilityLabel="Song title"
            autoComplete="off"
            autoFocus={isNew}
            returnKeyType="next"
          />
          <Text style={styles.save}>✦ {SAVE_TEXT[status]}</Text>
        </View>
      </View>
      <ScrollView style={styles.doc} contentContainerStyle={[styles.column, styles.docInner]} keyboardShouldPersistTaps="handled">
        {song.arrangement.map((occ) => {
          const section = song.sections[occ.sectionId];
          if (!section) return null;
          const [bg, ink] = TAG[section.kind];
          return (
            <View key={occ.id} style={styles.sec}>
              <View style={styles.sechd}>
                <Text style={[styles.stag, { backgroundColor: bg, color: ink }]}>{section.name}</Text>
              </View>
              <View style={styles.card}>
                <TextInput
                  testID="section-text"
                  style={styles.lyrics}
                  value={sectionText(section)}
                  onChangeText={(text) => commit(setSectionText(song, section.id, text))}
                  placeholder="write a line…"
                  placeholderTextColor={color.faint}
                  accessibilityLabel={`${section.name} lyrics`}
                  multiline
                  scrollEnabled={false}
                  autoCapitalize="sentences"
                  textAlignVertical="top"
                />
              </View>
            </View>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The web build (tests only) would draw the browser's focus ring around the fields. */
const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  hdr: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: color.border, gap: 10 },
  padded: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 34, lineHeight: 38, color: color.ink, fontWeight: '600' },
  crumb: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  title: { ...noOutline, fontSize: 32, lineHeight: 38, fontWeight: '800', color: color.ink, padding: 0 },
  save: { marginTop: 8, fontSize: 12, color: color.muted },
  doc: { flex: 1 },
  docInner: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 160 },
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  stag: { fontSize: 14, fontWeight: '800', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, overflow: 'hidden', transform: [{ rotate: '-2deg' }] },
  card: {
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    shadowColor: color.shadow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  lyrics: { ...noOutline, minHeight: 120, fontSize: 17, lineHeight: 30, fontWeight: '500', color: color.ink, padding: 0 },
});
