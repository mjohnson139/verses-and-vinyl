import type { Song, Version } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import type { TextStyle } from 'react-native';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Toast } from '../ui/Toast';
import { COLUMN, color } from '../ui/theme';
import { versionRow } from './historySheet';

interface Props {
  song: Song;
  versions: Version[];
  now: number;
  onSave: (name: string) => void;
  onCompare: (version: Version) => void;
  onClose: () => void;
  /** The editor's toast, drawn inside the sheet's modal so it shows above the sheet. */
  toast?: string;
}

/** The History sheet (prototype `historyHTML`): save a named version, and the versions newest first. */
export function HistorySheet({ song, versions, now, onSave, onCompare, onClose, toast }: Props) {
  const [name, setName] = useState('');
  const save = () => {
    onSave(name);
    setName('');
  };
  return (
    <Modal visible transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close history" />
        <ScrollView style={styles.sheet} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled" accessibilityViewIsModal testID="history-sheet">
          <View style={styles.top}>
            <View style={styles.grow}>
              <Text style={styles.heading} accessibilityRole="header">
                History
              </Text>
              <Text style={styles.sub}>Save a version any time. Compare one to bring parts of it back.</Text>
            </View>
            <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="history-close">
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          <View style={styles.saveRow}>
            <TextInput
              testID="version-name"
              style={styles.input}
              value={name}
              onChangeText={setName}
              onSubmitEditing={save}
              placeholder="Name this version (optional)"
              placeholderTextColor={color.faint}
              accessibilityLabel="Version name"
              autoComplete="off"
              maxLength={200}
            />
            <Pressable style={styles.primary} onPress={save} testID="version-save" accessibilityRole="button">
              <Text style={styles.primaryText}>Save version</Text>
            </Pressable>
          </View>
          {versions.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No versions yet</Text>
              <Text style={styles.emptyText}>Save a version and it shows up here.</Text>
            </View>
          ) : (
            versions.map((v) => {
              const row = versionRow(v, song, now);
              return (
                <View key={v.id} style={styles.row} testID="version-row">
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{row.title}</Text>
                    <Text style={styles.rowMeta}>
                      {row.meta}
                      {row.matchesNow ? ' · ' : ''}
                      {row.matchesNow ? <Text style={styles.matches}>matches now</Text> : null}
                    </Text>
                  </View>
                  {row.matchesNow ? null : (
                    <Pressable style={styles.compare} onPress={() => onCompare(v)} testID="version-compare" accessibilityRole="button" accessibilityLabel={`Compare ${row.title}`}>
                      <Text style={styles.compareText}>Compare</Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {toast ? <Toast text={toast} /> : null}
    </Modal>
  );
}

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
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
    flexGrow: 0,
    maxHeight: '90%',
  },
  inner: { padding: 18, paddingBottom: 28 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  grow: { flex: 1 },
  heading: { fontSize: 22, fontWeight: '800', color: color.ink },
  sub: { fontSize: 14, lineHeight: 20, color: color.muted, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 18, fontWeight: '800', color: color.ink },
  saveRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 14 },
  input: {
    ...noOutline,
    flex: 1,
    // Without it the placeholder's width pushes the row wider than the sheet.
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    fontSize: 16,
    color: color.ink,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 14,
  },
  primary: { minHeight: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  empty: { alignItems: 'center', paddingVertical: 22 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: color.ink, marginBottom: 4 },
  emptyText: { fontSize: 14, color: color.muted, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 8, borderTopWidth: 1, borderTopColor: color.border },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '800', color: color.ink },
  rowMeta: { fontSize: 12, color: color.muted, marginTop: 2 },
  matches: { fontStyle: 'italic', color: color.pinkDeep },
  compare: { minHeight: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: color.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  compareText: { fontSize: 14, fontWeight: '800', color: color.pinkDeep },
});
