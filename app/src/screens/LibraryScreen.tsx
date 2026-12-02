import { displayTitle } from '@verses-and-vinyl/domain';
import type { ID } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { readBuildInfo } from '../build/buildInfo';
import { buildLabel } from '../build/buildLabel';
import type { SaveStatus } from '../library/autosave';
import { ago, coverLetter, coverStyle, librarySubtitle } from '../library/library';
import type { SongEntry } from '../store';
import { COLUMN, color } from '../ui/theme';

const BUILD_LABEL = buildLabel(readBuildInfo());

interface Props {
  entries: SongEntry[];
  loaded: boolean;
  status: SaveStatus;
  now: number;
  onNew: () => void;
  onOpen: (id: ID) => void;
  onDelete: (id: ID) => void;
  /** The hidden long-press on the footer line: checks for an update and returns what to say. */
  onCheckUpdate: () => Promise<string>;
  /** A new version is downloaded: the footer offers to install it. */
  updateReady: boolean;
  onInstallUpdate: () => void;
  /** "Back up my songs": zips every song and opens the share sheet. Resolves with a line to show, or null. */
  onBackup: () => Promise<string | null>;
}

const NOTE_MS = 3000;

/** "My Songs": the new-song button and the songs, newest edit first (prototype `libHTML`). */
export function LibraryScreen({ entries, loaded, status, now, onNew, onOpen, onDelete, onCheckUpdate, updateReady, onInstallUpdate, onBackup }: Props) {
  // For a moment after the long-press, the footer says what the check found.
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
      clearTimeout(noteTimer.current);
    },
    [],
  );
  const [backingUp, setBackingUp] = useState(false);
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const backupTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(backupTimer.current), []);
  // A ref, not the state: two taps in one frame would both see backingUp false.
  const backupBusy = useRef(false);
  const backUp = async () => {
    if (backupBusy.current) return;
    backupBusy.current = true;
    clearTimeout(backupTimer.current);
    setBackupNote(null);
    setBackingUp(true);
    const said = await onBackup();
    backupBusy.current = false;
    if (!mounted.current) return;
    setBackingUp(false);
    setBackupNote(said);
    if (said) backupTimer.current = setTimeout(() => setBackupNote(null), NOTE_MS);
  };
  const checkUpdate = async () => {
    clearTimeout(noteTimer.current);
    setNote('Checking for an update…');
    const said = await onCheckUpdate();
    if (!mounted.current) return;
    setNote(said);
    noteTimer.current = setTimeout(() => setNote(null), NOTE_MS);
  };
  const header = (
    <View>
      <Text style={styles.h1} accessibilityRole="header">
        My Songs
      </Text>
      <Text style={styles.sub}>{librarySubtitle(entries.length, status)}</Text>
      <Pressable style={styles.new} onPress={onNew} testID="new-song" accessibilityRole="button">
        <View style={styles.plus}>
          <Text style={styles.plusText}>+</Text>
        </View>
        <View>
          <Text style={styles.newTitle}>New song</Text>
          <Text style={styles.newSmall}>Blank page. Your words.</Text>
        </View>
      </Pressable>
      {entries.length ? <Text style={styles.lbl}>Recent</Text> : null}
    </View>
  );
  return (
    <FlatList
      testID="library"
      style={styles.page}
      contentContainerStyle={styles.column}
      data={entries}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
      ListFooterComponent={
        <View style={styles.foot}>
          {entries.length ? (
            <View style={styles.backup}>
              <Pressable
                style={({ pressed }) => [styles.backupButton, (pressed || backingUp) && styles.backupPressed]}
                onPress={backUp}
                disabled={backingUp}
                testID="backup"
                accessibilityRole="button"
                accessibilityState={{ busy: backingUp }}
              >
                <Text style={styles.backupTitle}>{backingUp ? 'Backing up…' : 'Back up my songs'}</Text>
              </Pressable>
              <Text style={styles.backupSmall} testID="backup-note">
                {backupNote ?? 'Every song in one zip, for Files, Drive or email.'}
              </Text>
            </View>
          ) : null}
          <Text style={styles.build} testID="build-label" onLongPress={checkUpdate} accessibilityHint="Long-press to check for an update">
            {note ?? BUILD_LABEL}
          </Text>
          {/* Left alone, the new version installs the next time the app starts. */}
          {updateReady ? (
            <View style={styles.ready} testID="update-ready">
              <Text style={styles.build}>New version ready · </Text>
              {/* A finger-sized target around small text. */}
              <Pressable onPress={onInstallUpdate} hitSlop={{ top: 14, bottom: 14, left: 12, right: 16 }} accessibilityRole="button" testID="install-update">
                {({ pressed }) => <Text style={[styles.build, styles.install, pressed && styles.installPressed]}>Install</Text>}
              </Pressable>
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        loaded ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No songs yet</Text>
            <Text style={styles.emptyText}>Tap New song and write your first line.</Text>
          </View>
        ) : undefined
      }
      renderItem={({ item }) => {
        const title = displayTitle(item);
        const cover = coverStyle(item.id);
        return (
          <View style={styles.card} testID="song-row">
            <Pressable style={styles.open} onPress={() => onOpen(item.id)} accessibilityRole="button" accessibilityLabel={`Open ${title}`}>
              <View style={[styles.cover, { backgroundColor: cover.bg, transform: [{ rotate: `${cover.tilt}deg` }] }]}>
                <Text style={[styles.coverText, { color: cover.fg }]}>{coverLetter(item)}</Text>
              </View>
              <View style={styles.txt}>
                <Text style={styles.t1} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.t3}>Edited {ago(item.updatedAt, now)}</Text>
              </View>
            </Pressable>
            <Pressable
              style={styles.del}
              onPress={() => onDelete(item.id)}
              testID="delete-song"
              accessibilityRole="button"
              accessibilityLabel={`Delete ${title}`}
            >
              <Text style={styles.delText}>✕</Text>
            </Pressable>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', paddingTop: 26, paddingHorizontal: 18, paddingBottom: 120 },
  h1: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -0.8, color: color.ink },
  sub: { marginTop: 8, marginBottom: 22, fontSize: 15, color: color.muted },
  new: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 24,
    backgroundColor: color.pink,
    marginBottom: 30,
    shadowColor: color.pinkDeep,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  plus: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-4deg' }] },
  plusText: { color: color.pink, fontSize: 32, fontWeight: '800', lineHeight: 36 },
  newTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 4 },
  newSmall: { color: color.pinkSoft, fontSize: 14 },
  lbl: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted, marginBottom: 6 },
  card: {
    flexDirection: 'row',
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: color.shadow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  cover: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  coverText: { fontSize: 26, fontWeight: '800' },
  txt: { flex: 1, minWidth: 0, gap: 2 },
  t1: { fontSize: 18, fontWeight: '800', color: color.ink },
  t3: { fontSize: 12, color: '#7A5A88' },
  del: { width: 52, borderLeftWidth: 2, borderLeftColor: color.border, alignItems: 'center', justifyContent: 'center' },
  delText: { color: color.danger, fontSize: 18, fontWeight: '700' },
  foot: { marginTop: 28, marginBottom: 24, gap: 6 },
  backup: { alignItems: 'center', gap: 8, marginBottom: 22 },
  backupButton: { paddingVertical: 12, paddingHorizontal: 22, borderRadius: 999, borderWidth: 2, borderColor: color.border, backgroundColor: color.card },
  backupPressed: { opacity: 0.6 },
  backupTitle: { fontSize: 15, fontWeight: '800', color: color.ink },
  backupSmall: { fontSize: 13, color: color.muted, textAlign: 'center' },
  build: { fontSize: 11, color: color.faint, textAlign: 'center' },
  install: { color: color.pink, fontWeight: '800' },
  ready: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  installPressed: { opacity: 0.5 },
  empty: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: color.emptyBorder,
    borderRadius: 22,
    paddingVertical: 26,
    paddingHorizontal: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: color.ink, marginBottom: 6 },
  emptyText: { fontSize: 15, lineHeight: 22, color: color.muted, textAlign: 'center' },
});
