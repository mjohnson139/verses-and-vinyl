import { createSong, isBlankSong } from '@verses-and-vinyl/domain';
import type { ID, Song } from '@verses-and-vinyl/domain';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { LayoutAnimationConfig } from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { checkMessage, createUpdater } from './src/build/updater';
import { realUpdatesPort } from './src/build/updatesPort';
import { removeChat } from './src/helper/chatStorage';
import { createAutosave } from './src/library/autosave';
import { backUpSongs } from './src/library/backup';
import { useIncomingFiles } from './src/library/incomingShare';
import { pickFiles } from './src/library/pickFiles';
import { RESTORE_FAILED, restoreSongs } from './src/library/restore';
import type { IncomingFile } from './src/library/restore';
import { shareFile } from './src/library/shareFile';
import type { SaveStatus } from './src/library/autosave';
import { openAfterDelete } from './src/library/pane';
import { deletedToast, leaveAction, removeEntry, sameEntries, upsertEntry } from './src/library/library';
import { EditorScreen } from './src/screens/EditorScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { store } from './src/store';
import { deviceFs, storeRoot } from './src/store/deviceFs';
import type { SongEntry } from './src/store';
import { LIST_WIDTH, columnFor, layoutFor } from './src/ui/layout';
import { color } from './src/ui/theme';

const TOAST_MS = 4500;
/** How many deleted songs Undo on My Songs can bring back. */
const UNDO_LIMIT = 20;

interface Deleted {
  song: Song;
  text: string;
}

/**
 * The Phase 1 app: the library and the plain editor, with no router. The
 * rules (autosave, blank-song discard, the list) live in src/library; this
 * file only wires them to the store and the screens.
 */
export default function App() {
  const [entries, setEntries] = useState<SongEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [open, setOpen] = useState<Song | null>(null);
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  // Undo and Redo on My Songs (owner, 2026-12-12: "Undo redo?"): deleted songs to bring back, newest last, and
  // songs brought back that Redo deletes again. A new delete clears Redo. Kept in memory only, until the app closes.
  const [undoable, setUndoable] = useState<Song[]>([]);
  const [redoable, setRedoable] = useState<Song[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const layout = layoutFor(useWindowDimensions().width);
  const split = layout === 'split';
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const entriesRef = useRef(entries);
  // The editor's newest copy (Back reads this, not the copy it opened with), and a guard so a leave runs once.
  const editing = useRef<Song | null>(null);
  const leaving = useRef(false);
  // Bumped by every list change the songwriter makes, so a slow launch rescan can't undo one.
  const edits = useRef(0);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const autosave = useMemo(() => createAutosave({ save: (song) => store.saveSong(song), onStatus: setStatus }), []);

  // Launch: show the index, then rescan in the background (covers a kill between a song write and the index write).
  useEffect(() => {
    let live = true;
    void (async () => {
      const first = await store.listSongs();
      if (!live) return;
      setEntries(first);
      setLoaded(true);
      const before = edits.current;
      const fresh = await store.rescan();
      if (live && edits.current === before && !sameEntries(entriesRef.current, fresh)) setEntries(fresh);
    })();
    return () => {
      live = false;
    };
  }, []);

  // Over-the-air updates (test builds only, main and preview): download in the background, run them only on My Songs.
  // A downloaded update is offered in the footer of My Songs ("New version ready · Install"); left
  // alone, expo-updates installs it on the next cold start. Install restarts
  // the app, so it waits for a moment with no song open, opening or closing, and for every word on
  // disk; checked again after saving, since the songwriter can act meanwhile.
  const updater = useMemo(() => createUpdater(realUpdatesPort(), Date.now), []);
  const opening = useRef(false);
  const [offerUpdate, setOfferUpdate] = useState(false);
  const refreshOffer = useCallback(() => setOfferUpdate(updater.shouldOffer()), [updater]);
  const onUpdateNow = useCallback(() => {
    const safe = () => !editing.current && !leaving.current && !opening.current;
    if (!safe()) return;
    void updater
      .applyIfReady(async () => {
        await autosave.flushAll();
        if (autosave.hasUnsaved() || !safe()) throw new Error('not a safe moment to reload');
      })
      .then(refreshOffer);
    setOfferUpdate(false);
  }, [updater, autosave, refreshOffer]);

  // "Back up my songs": saves anything still pending first, so the zip has the newest words.
  const onBackup = useCallback(
    () =>
      backUpSongs({
        saveAll: async () => {
          await autosave.flushAll();
          return !autosave.hasUnsaved();
        },
        exportSongs: () => store.exportSongs(),
        exportAlbums: () => store.exportAlbums(),
        share: shareFile,
        now: Date.now,
      }),
    [autosave],
  );

  // "Bring songs back in" (the menu) and files sent from another app: both import the same way.
  const [shareNote, setShareNote] = useState<string | null>(null);
  // One import at a time: a share can arrive while the menu's import runs.
  const importing = useRef<Promise<unknown>>(Promise.resolve());
  const bringIn = useCallback(
    (files: IncomingFile[]) => {
      const importOnce = async () => {
        const { message, changed } = await restoreSongs(files, {
          saveAll: async () => {
            await autosave.flushAll();
            return !autosave.hasUnsaved();
          },
          exportSongs: () => store.exportSongs(),
          listVersions: (id) => store.listVersions(id),
          saveSong: (song) => store.saveSong(song),
          saveVersion: (id, version) => store.saveVersion(id, version),
          listAlbums: () => store.listAlbums(),
          saveAlbum: (album) => store.saveAlbum(album),
          now: Date.now,
        });
        if (changed) {
          edits.current++;
          const fresh = await store.listSongs().catch(() => null);
          if (fresh) setEntries(fresh);
          setNow(Date.now());
        }
        return message;
      };
      const run = importing.current.then(importOnce);
      importing.current = run.catch(() => undefined);
      return run;
    },
    [autosave],
  );
  const onRestore = useCallback(async () => {
    let files: IncomingFile[] | null;
    try {
      files = await pickFiles();
    } catch {
      return RESTORE_FAILED;
    }
    return files ? bringIn(files) : null;
  }, [bringIn]);
  // Going to the background saves now; coming back checks for an update.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void autosave.flushAll();
      else void updater.onForeground().then(refreshOffer);
    });
    return () => sub.remove();
  }, [autosave, updater, refreshOffer]);

  // The hidden long-press on the footer line of My Songs: check now, and offer an update again.
  const onCheckUpdate = useCallback(async () => {
    const result = await updater.checkNow();
    refreshOffer();
    return checkMessage(result);
  }, [updater, refreshOffer]);

  const goLibrary = useCallback(
    async (fromEditor: Song) => {
      if (leaving.current) return;
      leaving.current = true;
      edits.current++;
      const song = editing.current ?? fromEditor;
      if (!isBlankSong(song)) {
        await autosave.flush(song.id);
        setEntries((list) => upsertEntry(list, song));
      } else {
        const inLibrary = entriesRef.current.some((e) => e.id === song.id);
        const written = (await autosave.discard(song.id)) || inLibrary;
        if (leaveAction(song, written) === 'delete') {
          await store.deleteSong(song.id);
          removeChat(deviceFs, storeRoot, song.id);
        }
        setEntries((list) => removeEntry(list, song.id));
      }
      setNow(Date.now());
      editing.current = null;
      setOpen(null);
      leaving.current = false;
    },
    [autosave],
  );

  // A share from Files, Mail or Drive: close the song (saving it), bring the files in, and say what came in on My Songs.
  const shareTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(shareTimer.current), []);
  const onShared = useCallback(
    async (files: IncomingFile[]) => {
      let text: string;
      // The note shows on My Songs, and Back must not land on a hidden Settings.
      setSettingsOpen(false);
      try {
        if (editing.current) await goLibrary(editing.current);
        text = await bringIn(files);
      } catch {
        text = RESTORE_FAILED;
      }
      clearTimeout(shareTimer.current);
      setShareNote(text);
      shareTimer.current = setTimeout(() => setShareNote(null), TOAST_MS);
    },
    [bringIn, goLibrary],
  );
  useIncomingFiles(onShared);

  // Android back in Settings goes back to My Songs.
  useEffect(() => {
    if (!settingsOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSettingsOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [settingsOpen]);

  // Android back in the editor goes to the library.
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void goLibrary(open);
      return true;
    });
    return () => sub.remove();
  }, [open, goLibrary]);

  const showToast = (d: Deleted | null) => {
    clearTimeout(toastTimer.current);
    setDeleted(d);
    if (d) toastTimer.current = setTimeout(() => setDeleted(null), TOAST_MS);
  };

  const edit = (song: Song) => {
    editing.current = song;
    setSettingsOpen(false);
    setOpen(song);
  };
  // In two panes a song can be open while another is picked: leave it first, as Back does (saves it, drops it if blank).
  const leaveOpen = async () => {
    if (split && editing.current) await goLibrary(editing.current);
  };
  const onNew = async () => {
    showToast(null);
    await leaveOpen();
    edit(createSong(Date.now()));
  };
  const onOpen = async (id: ID) => {
    if (split && editing.current?.id === id) return;
    showToast(null);
    await leaveOpen();
    opening.current = true;
    try {
      await autosave.flush(id);
      // A copy that has not reached the disk yet (a save failed) is newer than the file.
      const song = autosave.latest(id) ?? (await store.loadSong(id).catch(() => null));
      if (song) edit(song);
      else setEntries((list) => removeEntry(list, id));
    } finally {
      opening.current = false;
    }
  };
  const onDelete = async (id: ID, fromRedo = false) => {
    edits.current++;
    try {
      const song = autosave.latest(id) ?? (await store.loadSong(id));
      await autosave.discard(id);
      await store.deleteSong(id);
      // The helper's chat lives only as long as the song.
      removeChat(deviceFs, storeRoot, id);
      setEntries((list) => removeEntry(list, id));
      if (open && openAfterDelete(open.id, id) === null) {
        editing.current = null;
        setOpen(null);
      }
      if (song) {
        if (!fromRedo) showToast({ song, text: deletedToast(song) });
        setUndoable((list) => [...list.filter((s) => s.id !== song.id), song].slice(-UNDO_LIMIT));
      }
      if (!fromRedo) setRedoable([]);
    } catch {
      setStatus('error');
    }
  };
  const onUndo = async () => {
    const song = deleted?.song ?? undoable[undoable.length - 1];
    if (!song) return;
    edits.current++;
    try {
      await store.saveSong(song);
      showToast(null);
      setUndoable((list) => list.filter((s) => s.id !== song.id));
      setRedoable((list) => [...list, song]);
      setEntries((list) => upsertEntry(list, song));
    } catch {
      setStatus('error');
    }
  };

  const onRedo = async () => {
    const song = redoable[redoable.length - 1];
    if (!song) return;
    setRedoable((list) => list.slice(0, -1));
    await onDelete(song.id, true);
  };

  // Each editor change: the editor stamps updatedAt; keep the newest copy and save it on the debounce.
  const onChange = useCallback(
    (song: Song) => {
      editing.current = song;
      autosave.queue(song);
      // In two panes the list is on screen: the open song shows in it as soon as it has words.
      if (split && !isBlankSong(song)) setEntries((list) => upsertEntry(list, song));
    },
    [autosave, split],
  );

  // While Settings is up, screen readers skip the panes underneath.
  const hidden = settingsOpen ? ({ importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const) : {};

  // The sheets' drag to close needs the gesture root; the editor follows the keyboard frame by frame through the keyboard provider.
  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
            {/* One tree for every layout, so the editor and the list stay mounted when the window changes size. */}
            <LayoutAnimationConfig skipExiting>
              <View style={styles.panes}>
                {split || !open ? (
                  <View style={split ? styles.listPane : styles.root} {...hidden}>
                    <LibraryScreen entries={entries} loaded={loaded} status={status} now={now} onNew={onNew} onOpen={onOpen} onDelete={onDelete} onCheckUpdate={onCheckUpdate} updateReady={offerUpdate} onInstallUpdate={onUpdateNow} onBackup={onBackup} onRestore={onRestore} onOpenSettings={() => setSettingsOpen(true)} openId={split ? open?.id : null} notice={deleted ? { text: deleted.text, onUndo } : shareNote ? { text: shareNote } : null} history={{ canUndo: undoable.length > 0, canRedo: redoable.length > 0, onUndo, onRedo }} />
                  </View>
                ) : null}
                {open ? (
                  <View style={styles.root} {...hidden}>
                    <EditorScreen key={open.id} initial={open} status={status} onChange={onChange} onBack={goLibrary} versions={{ list: () => store.listVersions(open.id), save: (v) => store.saveVersion(open.id, v) }} hideBack={split} column={columnFor(layout)} />
                  </View>
                ) : split ? (
                  <View style={[styles.root, styles.none]} testID="no-song-open" {...hidden}>
                    <Text style={styles.noneText}>Pick a song, or start a new one.</Text>
                  </View>
                ) : null}
                {/* Over the panes, which stay mounted underneath, so an open song keeps its place. */}
                {settingsOpen ? (
                  <View style={[StyleSheet.absoluteFill, styles.root]} accessibilityViewIsModal>
                    <SettingsScreen onBack={() => setSettingsOpen(false)} />
                  </View>
                ) : null}
              </View>
            </LayoutAnimationConfig>
            <StatusBar style="dark" />
          </SafeAreaView>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.page },
  panes: { flex: 1, flexDirection: 'row' },
  listPane: { width: LIST_WIDTH, borderRightWidth: 2, borderRightColor: color.border, backgroundColor: color.page },
  none: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  noneText: { fontSize: 17, color: color.muted, textAlign: 'center' },
});
