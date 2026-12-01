import { touch } from '@verses-and-vinyl/domain';
import type { SectionKind, Song } from '@verses-and-vinyl/domain';
import { useLayoutEffect, useRef, useState } from 'react';
import type { TextStyle } from 'react-native';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SongDetails } from '../editor/SongDetails';
import { LineField } from '../editor/LineField';
import type { LineFieldHandle } from '../editor/LineField';
import { backspace, enter, typeText, withEditableLines } from '../editor/lineEdit';
import type { LineEdit } from '../editor/lineEdit';
import type { SaveStatus } from '../library/autosave';
import { COLUMN, color } from '../ui/theme';

interface Props {
  initial: Song;
  status: SaveStatus;
  /** Every committed change, already stamped with `touch`. */
  onChange: (song: Song) => void;
  onBack: (song: Song) => void;
}

const now = () => Date.now();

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
 * The song editor: the title, then each section in play order with one
 * wrapping text field per lyric line. Enter, Backspace and paste are decided
 * by `editor/lineEdit`; this screen applies the result and moves focus.
 */
export function EditorScreen({ initial, status, onChange, onBack }: Props) {
  const [song, setSong] = useState(() => withEditableLines(initial));
  // The latest song, so two quick keys never edit a stale copy.
  const latest = useRef(song);
  const commit = (next: Song) => {
    const stamped = touch(next, now());
    latest.current = stamped;
    setSong(stamped);
    onChange(stamped);
  };
  const handles = useRef(new Map<string, LineFieldHandle>());
  const pending = useRef<{ key: string; at: number } | null>(null);
  const apply = ({ song: next, caret }: LineEdit, occId: string) => {
    commit(next);
    if (caret) pending.current = { key: `${occId}:${caret.lineId}`, at: caret.at };
  };
  // Focus stays in the occurrence the key was pressed in.
  useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    // Cleared either way: a caret for a line that didn't mount must not steal focus later.
    pending.current = null;
    handles.current.get(p.key)?.focusAt(p.at);
  });
  const focusFirstLine = () => {
    const occ = song.arrangement[0];
    const first = occ && song.sections[occ.sectionId]?.lines[0];
    if (occ && first) handles.current.get(`${occ.id}:${first.id}`)?.focusAt(0);
  };
  const isNew = !initial.title && Object.values(initial.sections).every((s) => s.lines.every((l) => !l.text));

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="editor">
      <View style={styles.hdr}>
        <View style={[styles.column, styles.padded, styles.row]}>
          {/* The arrow and "My Songs" are one button. */}
          <Pressable
            style={({ pressed }) => [styles.backRow, pressed && styles.pressed]}
            onPress={() => onBack(song)}
            testID="back"
            accessibilityRole="button"
            accessibilityLabel="Back to My Songs"
          >
            <View style={styles.back}>
              <Text style={styles.backText}>‹</Text>
            </View>
            <Text style={styles.crumb}>My Songs</Text>
          </Pressable>
        </View>
        <View style={[styles.column, styles.padded]}>
          <TextInput
            testID="song-title"
            style={styles.title}
            value={song.title}
            onChangeText={(title) => commit({ ...latest.current, title })}
            placeholder="Name your song"
            placeholderTextColor={color.faint}
            accessibilityLabel="Song title"
            autoComplete="off"
            autoFocus={isNew}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={focusFirstLine}
          />
          <SongDetails
            song={song}
            onChange={(edit) => {
              const next = edit(latest.current);
              if (next !== latest.current) commit(next);
            }}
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
                {section.lines.map((line) => {
                  const key = `${occ.id}:${line.id}`;
                  return (
                    <LineField
                      key={line.id}
                      text={line.text}
                      handleRef={(h) => (h ? handles.current.set(key, h) : handles.current.delete(key))}
                      onChangeText={(text) => apply(typeText(latest.current, section.id, line.id, text), occ.id)}
                      onEnter={(at) => apply(enter(latest.current, section.id, line.id, at), occ.id)}
                      onBackspace={(selection) => {
                        const edit = backspace(latest.current, section.id, line.id, selection);
                        if (!edit) return false;
                        apply(edit, occ.id);
                        return true;
                      }}
                    />
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The web build (tests only) would draw the browser's focus ring around the title. */
const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  hdr: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: color.border, gap: 10 },
  padded: { paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
  backRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 12, minHeight: 44, borderRadius: 14 },
  pressed: { opacity: 0.6 },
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
});
