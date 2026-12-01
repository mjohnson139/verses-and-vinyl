import { createSong, isBlankSong } from '@verses-and-vinyl/domain';
import type { ID, Song } from '@verses-and-vinyl/domain';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { readBuildInfo } from './src/build/buildInfo';
import { checkMessage, createUpdater } from './src/build/updater';
import { realUpdatesPort } from './src/build/updatesPort';
import { createAutosave } from './src/library/autosave';
import type { SaveStatus } from './src/library/autosave';
import { deletedToast, leaveAction, removeEntry, sameEntries, upsertEntry } from './src/library/library';
import { ChordsSpikeScreen } from './spike/ChordsSpikeScreen';
import { EditorScreen } from './src/screens/EditorScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { store } from './src/store';
import type { SongEntry } from './src/store';
import { Toast } from './src/ui/Toast';
import { color } from './src/ui/theme';

const TOAST_MS = 4500;
/** The #33 spike screen opens only in test builds (preview channel, development, the e2e web build), never in production. Removed by #34. */
const SPIKE_ENTRY = __DEV__ || Platform.OS === 'web' || readBuildInfo().channel === 'preview';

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
  // The #33 chords spike screen, reached by a hidden long-press on "My Songs"; removed by #34.
  const [spike, setSpike] = useState(false);
  const [now, setNow] = useState(() => Date.now());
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

  // Over-the-air updates (preview builds only): download in the background, run them only on My Songs.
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
        if (leaveAction(song, written) === 'delete') await store.deleteSong(song.id);
        setEntries((list) => removeEntry(list, song.id));
      }
      setNow(Date.now());
      editing.current = null;
      setOpen(null);
      leaving.current = false;
    },
    [autosave],
  );

  // Android back leaves the #33 spike screen.
  useEffect(() => {
    if (!spike) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSpike(false);
      return true;
    });
    return () => sub.remove();
  }, [spike]);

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
    setOpen(song);
  };
  const onNew = () => {
    showToast(null);
    edit(createSong(Date.now()));
  };
  const onOpen = async (id: ID) => {
    showToast(null);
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
  const onDelete = async (id: ID) => {
    edits.current++;
    try {
      const song = autosave.latest(id) ?? (await store.loadSong(id));
      await autosave.discard(id);
      await store.deleteSong(id);
      setEntries((list) => removeEntry(list, id));
      if (song) showToast({ song, text: deletedToast(song) });
    } catch {
      setStatus('error');
    }
  };
  const onUndo = async () => {
    if (!deleted) return;
    const { song } = deleted;
    edits.current++;
    try {
      await store.saveSong(song);
      showToast(null);
      setEntries((list) => upsertEntry(list, song));
    } catch {
      setStatus('error');
    }
  };

  // Each editor change: the editor stamps updatedAt; keep the newest copy and save it on the debounce.
  const onChange = useCallback(
    (song: Song) => {
      editing.current = song;
      autosave.queue(song);
    },
    [autosave],
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        {spike && !open ? (
          <ChordsSpikeScreen onBack={() => setSpike(false)} />
        ) : open ? (
          <EditorScreen key={open.id} initial={open} status={status} onChange={onChange} onBack={goLibrary} />
        ) : (
          <View style={styles.root}>
            <LibraryScreen entries={entries} loaded={loaded} status={status} now={now} onNew={onNew} onOpen={onOpen} onDelete={onDelete} onCheckUpdate={onCheckUpdate} updateReady={offerUpdate} onInstallUpdate={onUpdateNow} onOpenSpike={SPIKE_ENTRY ? () => setSpike(true) : undefined} />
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
