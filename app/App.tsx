import { createSong, isBlankSong } from '@verses-and-vinyl/domain';
import type { ID, Song } from '@verses-and-vinyl/domain';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { createAutosave } from './src/library/autosave';
import type { SaveStatus } from './src/library/autosave';
import { deletedToast, leaveAction, removeEntry, sameEntries, upsertEntry } from './src/library/library';
import { EditorScreen } from './src/screens/EditorScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { store } from './src/store';
import type { SongEntry } from './src/store';
import { Toast } from './src/ui/Toast';
import { color } from './src/ui/theme';

const TOAST_MS = 4500;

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
  const [now, setNow] = useState(() => Date.now());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const entriesRef = useRef(entries);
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
      const fresh = await store.rescan();
      if (live && !sameEntries(entriesRef.current, fresh)) setEntries(fresh);
    })();
    return () => {
      live = false;
    };
  }, []);

  // Going to the background saves now.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void autosave.flushAll();
    });
    return () => sub.remove();
  }, [autosave]);

  const goLibrary = useCallback(
    async (song: Song) => {
      if (!isBlankSong(song)) {
        await autosave.flush(song.id);
        setEntries((list) => upsertEntry(list, song));
      } else {
        const inLibrary = entriesRef.current.some((e) => e.id === song.id);
        const written = (await autosave.discard(song.id)) || inLibrary;
        if (leaveAction(song, written) === 'delete') await store.deleteSong(song.id);
        setEntries((list) => removeEntry(list, song.id));
      }
      setNow(Date.now());
      setOpen(null);
    },
    [autosave],
  );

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

  const onNew = () => {
    showToast(null);
    setOpen(createSong(Date.now()));
  };
  const onOpen = async (id: ID) => {
    showToast(null);
    await autosave.flush(id);
    const song = await store.loadSong(id);
    if (song) setOpen(song);
    else setEntries((list) => removeEntry(list, id));
  };
  const onDelete = async (id: ID) => {
    await autosave.discard(id);
    const song = await store.loadSong(id);
    setEntries((list) => removeEntry(list, id));
    await store.deleteSong(id);
    if (song) showToast({ song, text: deletedToast(song) });
  };
  const onUndo = async () => {
    if (!deleted) return;
    const { song } = deleted;
    showToast(null);
    await store.saveSong(song);
    setEntries((list) => upsertEntry(list, song));
  };

  // Each editor change: the domain re-stamps updatedAt; save it on the debounce.
  const onChange = useCallback((song: Song) => autosave.queue(song), [autosave]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        {open ? (
          <EditorScreen key={open.id} initial={open} status={status} onChange={onChange} onBack={goLibrary} />
        ) : (
          <View style={styles.root}>
            <LibraryScreen entries={entries} loaded={loaded} status={status} now={now} onNew={onNew} onOpen={onOpen} onDelete={onDelete} />
            {deleted ? <Toast text={deleted.text} onUndo={onUndo} /> : null}
          </View>
        )}
        <StatusBar style="dark" />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.page },
});
