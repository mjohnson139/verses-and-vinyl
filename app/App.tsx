import { isBlankSong, newId } from '@verses-and-vinyl/domain';
import type { AppState as ActionState, Album, Band, ID, Player, ProposalRow, Song, SongTextInput, SongView } from '@verses-and-vinyl/domain';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { LayoutAnimationConfig } from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { checkMessage, createUpdater } from './src/build/updater';
import { realUpdatesPort } from './src/build/updatesPort';
import type { AskAbout } from './src/helper/appHelper';
import { AskSheet } from './src/helper/AskSheet';
import type { AskPrefill } from './src/helper/AskSheet';
import { moveStep, runApplyFlow, runAskFlow, stepTouchesSong } from './src/helper/askFlow';
import type { AskReview, AskStep } from './src/helper/askFlow';
import { appliedText, ASK_COPY, skippedLine } from './src/helper/askModel';
import { createLibraryLoader, discardCommitted } from './src/helper/askLibrary';
import { getChatProvider } from './src/helper/chatProviderFor';
import { removeChat } from './src/helper/chatStorage';
import { useHelperEnabled } from './src/helper/useHelper';
import { AddToAlbumSheet } from './src/library/AddToAlbumSheet';
import { createAutosave } from './src/library/autosave';
import { keepingPlayers, songsOfBand, stepKeepingPlayers, withoutDeletedBand } from './src/library/deletedBands';
import { backUpSongs, UNSAVED_CHANGES } from './src/library/backup';
import { useIncomingFiles } from './src/library/incomingShare';
import { ImportTextSheet } from './src/library/ImportTextSheet';
import { pickFiles } from './src/library/pickFiles';
import { RESTORE_FAILED, restoreSongs } from './src/library/restore';
import type { IncomingFile } from './src/library/restore';
import { shareFile } from './src/library/shareFile';
import type { SaveStatus } from './src/library/autosave';
import { openAfterDelete } from './src/library/pane';
import { undoCall, readyToRun } from './src/library/albumUndo';
import type { AlbumCall } from './src/library/albumUndo';
import { deletedToast, leaveAction, removeEntry, sameEntries, upsertEntry } from './src/library/library';
import { AlbumScreen } from './src/screens/AlbumScreen';
import { AlbumsScreen } from './src/screens/AlbumsScreen';
import { BandsScreen } from './src/screens/BandsScreen';
import { EditorScreen } from './src/screens/EditorScreen';
import type { EditorMode } from './src/editor/ModeSwitch';
import { Toast } from './src/ui/Toast';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { store } from './src/store';
import { libraryState, onActionRejected, runAction, tryRunAction } from './src/store/actions';
import { commitState } from './src/store/commitState';
import { deviceFs, storeRoot } from './src/store/deviceFs';
import type { SongEntry } from './src/store';
import { LIST_WIDTH, columnFor, layoutFor } from './src/ui/layout';
import { color } from './src/ui/theme';
import { demoStore, isDeletedSong } from './src/music/deviceDemos';
import { useSunoReturn } from './src/music/suno/useSuno';
import { useMusicEnabled } from './src/music/useDemos';
import { DemosScreen } from './src/screens/DemosScreen';

const TOAST_MS = 4500;
/** How many deleted songs Undo on My Songs can bring back. */
const UNDO_LIMIT = 20;

/** Where a deleted song was on an album, so Undo puts it back there. */
interface Placed {
  albumId: ID;
  at: number;
}

interface Deleted {
  song: Song;
  placed: Placed[];
  text: string;
}

/** One step of Undo and Redo on My Songs: a deleted song, or everything one Apply of the Ask sheet changed. */
type Step = { kind: 'delete'; song: Song; placed: Placed[] } | { kind: 'ask'; step: AskStep };
type AskStepEntry = Extract<Step, { kind: 'ask' }>;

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
  const [undoable, setUndoable] = useState<Step[]>([]);
  const [redoable, setRedoable] = useState<Step[]>([]);
  // The Ask sheet (epic #137, #148). The prefill's id changes on every opening, so the same text can fill the box again.
  const helperOn = useHelperEnabled();
  const [askOpen, setAskOpen] = useState(false);
  const [askPrefill, setAskPrefill] = useState<AskPrefill>({ id: 0, text: '' });
  const askAbout = useRef<AskAbout>({});
  // The open song's tab, so the editor keeps it when Ask puts a changed copy of the song in.
  const [editorMode, setEditorMode] = useState<EditorMode>('lyrics');
  const [settingsOpen, setSettingsOpen] = useState(false);
  // After the Suno sign-in, Settings shows the next step, also when the sign-in started the app again (#267).
  useSunoReturn(useCallback(() => setSettingsOpen(true), []));
  // Goes up when a song must open on its Sound tab, so an editor that is open already starts again there.
  const [soundOpens, setSoundOpens] = useState(0);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [bands, setBands] = useState<Band[]>([]);
  const [view, setView] = useState<SongView>('singles');
  // The album screen takes the place of My Songs; on a phone Back from a song returns to it because this stays set.
  const [openAlbumId, setOpenAlbumId] = useState<ID | null>(null);
  // The Albums screen (every album). An album opened from it sits on top, so Back returns here.
  const [albumsOpen, setAlbumsOpen] = useState(false);
  // The Demos screen (#185): every demo, by song. A song opened from it sits on top, so Back returns here.
  const [demosWanted, setDemosOpen] = useState(false);
  const musicOn = useMusicEnabled();
  const demosOpen = musicOn && demosWanted;
  // Song demos turned off closes the Demos screen for good, so turning it on again does not bring it back.
  if (!musicOn && demosWanted) setDemosOpen(false);
  // The Bands view (#215): the list, or one band when `bandId` is set. `overSong`: opened from the Band card, so on a
  // phone it covers the open song and Back returns to it.
  const [bandsView, setBandsView] = useState<{ bandId: ID | null; overSong: boolean } | null>(null);
  // Add to album: the song it is for stays set while the sheet closes.
  const [addToId, setAddToId] = useState<ID | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [albumToast, setAlbumToast] = useState<{ text: string; onUndo?: () => void; fromAsk?: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const layout = layoutFor(useWindowDimensions().width);
  const split = layout === 'split';
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const entriesRef = useRef(entries);
  const albumsRef = useRef(albums);
  const bandsRef = useRef(bands);
  // The editor's newest copy (Back reads this, not the copy it opened with), and a guard so a leave runs once.
  const editing = useRef<Song | null>(null);
  const leaving = useRef(false);
  // Bumped by every list change the songwriter makes, so a slow launch rescan can't undo one.
  const edits = useRef(0);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
  useEffect(() => {
    albumsRef.current = albums;
  }, [albums]);
  useEffect(() => {
    bandsRef.current = bands;
  }, [bands]);

  // Deleted bands and, for one deleted since launch, its players: a song that comes in may still name one (#215).
  const deletedBandsRef = useRef(new Map<ID, readonly Player[]>());
  const heal = useCallback((song: Song) => withoutDeletedBand(song, bandsRef.current, deletedBandsRef.current), []);

  const autosave = useMemo(() => createAutosave({ save: (song) => store.saveSong(song), onStatus: setStatus }), []);

  // Launch: show the index, then rescan in the background (covers a kill between a song write and the index write).
  useEffect(() => {
    let live = true;
    void (async () => {
      const [first, firstAlbums, firstBands] = await Promise.all([store.listSongs(), store.listAlbums().catch(() => []), store.listBands().catch(() => [])]);
      if (!live) return;
      setEntries(first);
      setAlbums(firstAlbums);
      setBands(firstBands);
      for (const { id } of await store.listDeletedBands().catch(() => [])) {
        if (!deletedBandsRef.current.has(id)) deletedBandsRef.current.set(id, []);
      }
      if (!live) return;
      setLoaded(true);
      const before = edits.current;
      const fresh = await store.rescan();
      if (live && edits.current === before && !sameEntries(entriesRef.current, fresh)) setEntries(fresh);
      // Demos of songs deleted before this launch go now (#183). Not at the delete, so Undo keeps them.
      try {
        demoStore.prune((id) => isDeletedSong(id));
      } catch {
        // Try again at the next launch.
      }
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
        exportBands: () => store.exportBands(),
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
          listBands: () => store.listBands(),
          saveBand: (band) => store.saveBand(band),
          listDeletedBands: () => store.listDeletedBands(),
          deletedPlayers: (id) => deletedBandsRef.current.get(id),
          now: Date.now,
        });
        if (changed) {
          edits.current++;
          const fresh = await store.listSongs().catch(() => null);
          if (fresh) setEntries(fresh);
          const freshAlbums = await store.listAlbums().catch(() => null);
          if (freshAlbums) setAlbums(freshAlbums);
          const freshBands = await store.listBands().catch(() => null);
          if (freshBands) setBands(freshBands);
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
  const [importOpen, setImportOpen] = useState(false);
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
        // The made-on time comes from the store, which set it at a new song's first save (#221). It replaces
        // the row's own time, which a new song does not have yet (or, in two panes, has only as a guess).
        const stored = await store.listSongs().catch(() => null);
        const row = stored?.find((e) => e.id === song.id);
        setEntries((list) => (row ? upsertEntry(removeEntry(list, song.id), song, row.createdAt) : upsertEntry(list, song)));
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
      setBandsView(null);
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

  // A change the catalog refused from My Songs or an album: say so. The editor shows its own toast.
  useEffect(
    () =>
      onActionRejected((text) => {
        if (editing.current) return;
        clearTimeout(shareTimer.current);
        setShareNote(text);
        shareTimer.current = setTimeout(() => setShareNote(null), TOAST_MS);
      }),
    [],
  );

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

  // Android back on an album goes to My Songs. A song or Settings on top has its own back.
  useEffect(() => {
    // An open album that went away (a restore, a delete) shows My Songs, so Back must not be a dead key there.
    if (!openAlbumId || !albums.some((a) => a.id === openAlbumId) || open || settingsOpen || bandsView) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpenAlbumId(null);
      return true;
    });
    return () => sub.remove();
  }, [openAlbumId, albums, open, settingsOpen, bandsView]);

  // Android back on the Demos screen goes to My Songs. A song or Settings on top has its own back.
  useEffect(() => {
    if (!demosOpen || open || settingsOpen || bandsView) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setDemosOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [demosOpen, open, settingsOpen, bandsView]);

  // Android back on the Albums screen goes to My Songs. An album, a song or Settings on top has its own back.
  useEffect(() => {
    if (!albumsOpen || albums.some((a) => a.id === openAlbumId) || open || settingsOpen || bandsView) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setAlbumsOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [albumsOpen, openAlbumId, albums, open, settingsOpen, bandsView]);

  // One step back in the Bands view: from a band to the list, then out.
  const bandsBack = useCallback(() => setBandsView((v) => (v?.bandId ? { ...v, bandId: null } : null)), []);
  const bandsOverSong = !split && !!open && !!bandsView?.overSong;

  // Android back in the Bands view. A song on top (not under it) has its own back.
  useEffect(() => {
    if (!bandsView || settingsOpen || (open && !bandsOverSong)) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      bandsBack();
      return true;
    });
    return () => sub.remove();
  }, [bandsView, settingsOpen, open, bandsOverSong, bandsBack]);

  const showToast = (d: Deleted | null) => {
    clearTimeout(toastTimer.current);
    setAlbumToast(null);
    setDeleted(d);
    if (d) toastTimer.current = setTimeout(() => setDeleted(null), TOAST_MS);
  };

  const setAlbumList = (next: Album[]) => {
    // The ref now, not after the render: a second change in the same frame must see this one.
    albumsRef.current = next;
    setAlbums(next);
  };
  // After a write that failed: the list on screen goes back to what the store holds.
  const resyncAlbums = () => {
    store.listAlbums().then(setAlbumList, () => undefined);
  };
  const setBandList = (next: Band[]) => {
    bandsRef.current = next;
    setBands(next);
  };
  const resyncBands = () => {
    store.listBands().then(setBandList, () => undefined);
  };
  // The state the actions check ids against: the songs in the list, and the open one (a new song is not in the list yet).
  const listState = (): ActionState => {
    const entries = entriesRef.current;
    const song = editing.current;
    return libraryState(song && !entries.some((e) => e.id === song.id) ? [...entries, song] : entries, albumsRef.current, bandsRef.current);
  };
  // The band a delete is running for, or null.
  const deletingBand = useRef<ID | null>(null);
  // Every change goes through the catalog; what changed is written by `commitState`.
  const write = (before: ActionState, after: ActionState) => {
    void commitState(store, before, after).catch(() => {
      setStatus('error');
      resyncAlbums();
      resyncBands();
    });
  };
  // A band change from the Band card. It changes no song; the card links a song with its own song edit.
  const runBandAction = (name: string, input: object) => {
    // A save now would write over the tombstone of the band being deleted.
    if (deletingBand.current && (input as { bandId?: ID }).bandId === deletingBand.current) return null;
    const before: ActionState = { songs: [], albums: albumsRef.current, bands: bandsRef.current };
    const result = runAction(before, name, input);
    if (!result.ok) return null;
    setBandList(result.state.bands ?? []);
    write(before, result.state);
    return result.state.bands ?? [];
  };
  const showAlbumToast = (text: string, undo: AlbumCall) => {
    clearTimeout(toastTimer.current);
    setDeleted(null);
    const onUndo = () => {
      showToast(null);
      const before = listState();
      const call = readyToRun(undo, before);
      if (!call) return;
      const result = runAction(before, call.name, call.input, call.ctx);
      if (!result.ok) return;
      setAlbumList(result.state.albums);
      write(before, result.state);
    };
    setAlbumToast({ text, onUndo });
    toastTimer.current = setTimeout(() => setAlbumToast(null), TOAST_MS);
  };
  // An album change. `undoText` adds a toast whose Undo runs the action that reverses it.
  const runAlbumAction = (name: string, call: object, undoText?: string) => {
    const input = call as { albumId?: ID; songId?: ID };
    const before = listState();
    const result = runAction(before, name, call);
    if (!result.ok) return;
    const undo = undoText && input.albumId ? undoCall(before, name, { albumId: input.albumId, songId: input.songId }) : null;
    setAlbumList(result.state.albums);
    write(before, result.state);
    if (undoText && undo) showAlbumToast(undoText, undo);
    // A change with no Undo (rename, colour, a tick) ends an older Undo, which would put back the album from before it.
    else if (albumToast) {
      clearTimeout(toastTimer.current);
      setAlbumToast(null);
    }
  };
  // Songs are not touched: the file becomes a tombstone, and Undo makes the album again.
  const removeAlbum = (album: Album) => {
    const before = listState();
    const result = runAction(before, 'deleteAlbum', { albumId: album.id });
    if (!result.ok) return;
    const undo = undoCall(before, 'deleteAlbum', { albumId: album.id });
    setAlbumList(result.state.albums);
    setOpenAlbumId(null);
    write(before, result.state);
    if (undo) showAlbumToast(`Deleted ${album.name}`, undo);
  };
  const addToAlbum = (id: ID) => {
    setAddToId(id);
    setAddOpen(true);
  };

  const edit = (incoming: Song, mode: EditorMode = 'lyrics') => {
    const song = heal(incoming);
    if (song !== incoming) autosave.queue(song);
    editing.current = song;
    setSettingsOpen(false);
    setEditorMode(mode);
    if (mode === 'sound') setSoundOpens((n) => n + 1);
    setOpen(song);
  };
  // In two panes a song can be open while another is picked: leave it first, as Back does (saves it, drops it if blank).
  const leaveOpen = async () => {
    if (split && editing.current) await goLibrary(editing.current);
  };
  const onNew = async () => {
    showToast(null);
    await leaveOpen();
    // Not saved yet: the autosave writes it with its first word, and a blank one is dropped on leaving.
    const made = runAction({ songs: [], albums: [], bands: bandsRef.current }, 'newSong', {});
    const song = made.ok ? made.state.songs[0] : undefined;
    if (song) edit(song);
  };
  const onImportText = async (input: SongTextInput): Promise<boolean> => {
    showToast(null);
    await leaveOpen();
    const made = runAction({ songs: [], albums: [], bands: bandsRef.current }, 'importSong', input);
    const song = made.ok ? made.state.songs[0] : undefined;
    if (!song) return false;
    // Saved at once, unlike a new blank song: it has words already, and the editor saves only on a change.
    edits.current++;
    autosave.queue(song);
    await autosave.flush(song.id);
    const stored = await store.listSongs().catch(() => null);
    setEntries((list) => upsertEntry(list, song, stored?.find((e) => e.id === song.id)?.createdAt ?? song.updatedAt));
    setImportOpen(false);
    edit(song);
    return true;
  };
  /** From Settings, after Connect Suno: opens the song where Make demo is. */
  const onOpenSound = async (id: ID) => {
    await onOpen(id, 'sound');
  };
  const onOpen = async (id: ID, mode: EditorMode = 'lyrics') => {
    if (split && editing.current?.id === id && mode === 'lyrics') return;
    showToast(null);
    await leaveOpen();
    opening.current = true;
    try {
      await autosave.flush(id);
      // A copy that has not reached the disk yet (a save failed) is newer than the file.
      const song = autosave.latest(id) ?? (await store.loadSong(id).catch(() => null));
      if (song) edit(song, mode);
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
      // A song with no file is still a row in the list: its entry stands in, for the action to find it.
      const subject = song ?? libraryState(entriesRef.current.filter((e) => e.id === id), []).songs[0];
      // Read now, after the waits above: an album changed meanwhile must not be written over.
      const albumsBefore = albumsRef.current;
      const before: ActionState = { songs: subject ? [subject] : [], albums: albumsBefore, bands: bandsRef.current };
      const result = tryRunAction(before, 'deleteSong', { songId: id });
      if (result.ok) {
        // The action also takes the song off its albums: the places are kept for Undo.
        const placed = albumsBefore.flatMap((a) => (a.trackIds.includes(id) ? [{ albumId: a.id, at: a.trackIds.indexOf(id) }] : []));
        // The list now, before the writes: a second change in the same frame must see it.
        setAlbumList(result.state.albums);
        try {
          await commitState(store, before, result.state);
        } catch (e) {
          resyncAlbums();
          throw e;
        }
        if (song) {
          if (!fromRedo) showToast({ song, placed, text: deletedToast(song) });
          setUndoable((list) => [...list.filter((e) => !(e.kind === 'delete' && e.song.id === song.id)), { kind: 'delete' as const, song, placed }].slice(-UNDO_LIMIT));
        }
      } else {
        // The action could not find the song, but the row must still go: write the tombstone.
        await store.deleteSong(id);
      }
      // The helper's chat lives only as long as the song.
      removeChat(deviceFs, storeRoot, id);
      setEntries((list) => removeEntry(list, id));
      if (open && openAfterDelete(open.id, id) === null) {
        editing.current = null;
        setOpen(null);
      }
      if (!fromRedo) setRedoable([]);
    } catch {
      setStatus('error');
    }
  };
  const onUndo = async () => {
    const entry: Step | undefined = deleted ? { kind: 'delete', song: deleted.song, placed: deleted.placed } : undoable[undoable.length - 1];
    if (!entry) return;
    if (entry.kind === 'ask') return moveAsk(entry, 'undo');
    const { placed } = entry;
    // The song may name a band that an Ask delete removed since.
    const song = heal(entry.song);
    edits.current++;
    try {
      // The song comes back with its places on the albums that still exist.
      const albums = albumsRef.current;
      const bands = bandsRef.current;
      const before: ActionState = { songs: [], albums, bands };
      let after: ActionState = { songs: [song], albums, bands };
      for (const p of placed) {
        const put = runAction(after, 'addToAlbum', { albumId: p.albumId, songIds: [song.id], at: p.at });
        if (put.ok) after = put.state;
      }
      setAlbumList(after.albums);
      try {
        await commitState(store, before, after);
      } catch (e) {
        resyncAlbums();
        throw e;
      }
      showToast(null);
      setUndoable((list) => list.filter((e) => !(e.kind === 'delete' && e.song.id === song.id)));
      setRedoable((list) => [...list, { kind: 'delete', song, placed }]);
      setEntries((list) => upsertEntry(list, song));
    } catch {
      setStatus('error');
    }
  };

  const onRedo = async () => {
    const entry = redoable[redoable.length - 1];
    if (!entry) return;
    setRedoable((list) => list.slice(0, -1));
    if (entry.kind === 'ask') return moveAsk(entry, 'redo');
    await onDelete(entry.song.id, true);
  };

  // ---- The Ask sheet (epic #137, #148). Every write goes through `commitState`; the sheet writes nothing. ----

  // Every song and album, once the autosave has written everything (it throws when a save did not go through).
  // Full songs are cached by id and updatedAt, so a second load reads only what changed.
  const [loadLibrary] = useState(() => createLibraryLoader({ autosave, store }));
  const loadFullState = () => loadLibrary(() => albumsRef.current, () => bandsRef.current);
  // `commitState`, then forget the autosave's copies of what it wrote, so a retry cannot write an old copy back.
  const commitAsk = async (before: ActionState, after: ActionState) => {
    try {
      await discardCommitted(autosave, await commitState(store, before, after));
      // A song that comes in later (Undo, a backup) may still name a band this write removed.
      for (const band of before.bands ?? []) {
        if (after.bands && !after.bands.some((b) => b.id === band.id)) deletedBandsRef.current.set(band.id, band.players);
      }
    } catch (e) {
      resyncAlbums();
      resyncBands();
      throw e;
    }
  };
  const createdAtById = () => Object.fromEntries(entriesRef.current.flatMap((e) => (e.createdAt === undefined ? [] : [[e.id, e.createdAt] as const])));
  // After a write: the list and albums come from the store (it keeps each song's createdAt); the open song shows what changed.
  const showWritten = async (before: ActionState, after: ActionState, openNew: boolean) => {
    const [fresh, freshAlbums, freshBands] = await Promise.all([store.listSongs(), store.listAlbums(), store.listBands()]);
    setEntries(fresh);
    setAlbumList(freshAlbums);
    setBandList(freshBands);
    setNow(Date.now());
    const kept = new Set(after.songs.map((s) => s.id));
    for (const gone of before.songs) if (!kept.has(gone.id)) removeChat(deviceFs, storeRoot, gone.id);
    const openId = editing.current?.id;
    if (openId) {
      const was = before.songs.find((s) => s.id === openId);
      const next = after.songs.find((s) => s.id === openId);
      if (was && !next) {
        editing.current = null;
        setOpen(null);
      } else if (next && next !== was) {
        // A new copy under a new key: the editor remounts and shows it.
        editing.current = next;
        setOpen(next);
      }
    } else if (openNew) {
      const made = after.songs.find((s) => !before.songs.some((b) => b.id === s.id));
      if (made) edit(made);
    }
  };
  const showStepToast = (text: string, onUndo: () => void) => {
    clearTimeout(toastTimer.current);
    setDeleted(null);
    setAlbumToast({ text, onUndo, fromAsk: true });
    toastTimer.current = setTimeout(() => setAlbumToast(null), TOAST_MS);
  };
  // Undo or Redo of one Apply: the items it touched go back (or forward) through commitState. Items edited since stay as they are.
  const moveAsk = async (entry: AskStepEntry, direction: 'undo' | 'redo') => {
    edits.current++;
    try {
      const loaded = await loadFullState();
      const before = loaded.state;
      const after = moveStep(loaded, entry.step, direction);
      if (!after) {
        // Nothing moved, so the step stays where it was.
        if (direction === 'redo') setRedoable((list) => [...list, entry]);
        clearTimeout(toastTimer.current);
        setDeleted(null);
        setAlbumToast({ text: ASK_COPY.unreadableBand, fromAsk: true });
        toastTimer.current = setTimeout(() => setAlbumToast(null), TOAST_MS);
        return;
      }
      await commitAsk(before, after);
      await showWritten(before, after, false);
      setAlbumToast(null);
      if (direction === 'undo') {
        setUndoable((list) => list.filter((e) => e !== entry));
        setRedoable((list) => [...list, entry]);
      } else {
        setUndoable((list) => [...list, entry].slice(-UNDO_LIMIT));
      }
    } catch {
      setStatus('error');
    }
  };
  const openAsk = (text = '', about: AskAbout = {}) => {
    askAbout.current = about;
    setAskPrefill((p) => ({ id: p.id + 1, text }));
    setAskOpen(true);
  };
  // "Ask for players" (#217), from the Band card of the open song.
  const askForSongBand = () => {
    const song = editing.current;
    if (!song) return;
    // A new, untouched song is not saved yet, and the helper reads only saved songs.
    if (!entriesRef.current.some((e) => e.id === song.id)) autosave.queue(song);
    openAsk('Suggest a band for this song: ', { songId: song.id });
  };
  const askForPlayers = (bandId: ID) => {
    const band = bandsRef.current.find((b) => b.id === bandId);
    if (band) openAsk(`Suggest players for the band ${band.name}: `, { bandId });
  };
  const onAskRun = (ask: string, signal: AbortSignal, onText: (textSoFar: string) => void) =>
    runAskFlow({ provider: getChatProvider(), loadState: loadFullState, createdAt: createdAtById, now: Date.now, makeId: newId, about: askAbout.current }, ask, signal, onText);
  // Apply: the kept rows run on the library as it is now, are written once, and become one step of Undo.
  const askApplying = useRef(false);
  const onAskApply = async (review: AskReview, rows: ProposalRow[]): Promise<string | null> => {
    // A second tap while the first runs does nothing: the first decides what the sheet shows.
    if (askApplying.current) return null;
    askApplying.current = true;
    edits.current++;
    try {
      const out = await runApplyFlow({ loadState: loadFullState, commit: commitAsk, now: Date.now, makeId: newId }, review, rows);
      if (out.kind === 'notSaved') return UNSAVED_CHANGES;
      if (out.kind === 'unreadable') return out.message;
      if (out.kind === 'nothing') return ASK_COPY.nothingApplied;
      await showWritten(out.before, out.after, rows.some((r) => r.keep && r.name === 'newSong'));
      const entry: AskStepEntry = { kind: 'ask', step: out.step };
      setRedoable([]);
      setUndoable((list) => [...list, entry].slice(-UNDO_LIMIT));
      const text = out.skipped > 0 ? `${appliedText(out.applied)}. ${skippedLine(out.skipped)}` : appliedText(out.applied);
      showStepToast(text, () => {
        setAlbumToast(null);
        void moveAsk(entry, 'undo');
      });
      return null;
    } catch {
      setStatus('error');
      return ASK_COPY.nothingApplied;
    } finally {
      askApplying.current = false;
    }
  };

  // The editor's Undo and Redo also reach the last Ask step when it changed the open song or its band (Matt, 2027-01-01).
  const lastUndo = deleted ? undefined : undoable[undoable.length - 1];
  const lastRedo = redoable[redoable.length - 1];
  const editorUndo = open && lastUndo?.kind === 'ask' && stepTouchesSong(lastUndo.step, open) ? lastUndo : undefined;
  const editorRedo = open && lastRedo?.kind === 'ask' && stepTouchesSong(lastRedo.step, open) ? lastRedo : undefined;
  const onEditorAskUndo = () => {
    if (editorUndo) void moveAsk(editorUndo, 'undo');
  };
  const onEditorAskRedo = () => {
    if (!editorRedo) return;
    setRedoable((list) => list.filter((e) => e !== editorRedo));
    void moveAsk(editorRedo, 'redo');
  };

  // ---- Bands (#215) ----

  const openBandFromCard = async (bandId: ID) => {
    const song = editing.current;
    // The list's "Used in N songs" must count the open song, which the list may not show yet.
    if (song && !isBlankSong(song)) {
      await autosave.flush(song.id);
      const fresh = await store.listSongs().catch(() => null);
      if (fresh) setEntries(fresh);
    }
    setBandsView({ bandId, overSong: true });
  };
  const openFromBands = async (id: ID) => {
    if (!split) {
      // The song under the Bands view (phone) is left first, as Back does.
      if (editing.current && editing.current.id !== id) await goLibrary(editing.current);
      setBandsView((v) => v && { ...v, overSong: false });
    }
    if (editing.current?.id !== id) await onOpen(id);
  };
  // Every song that uses the band is read from the store and gets a copy of its players, so its sound stays (R5).
  // Any song that cannot be read stops the delete, before a write.
  const removeBand = async (bandId: ID): Promise<boolean> => {
    if (deletingBand.current) return false;
    deletingBand.current = bandId;
    edits.current++;
    try {
      await autosave.flushAll();
      if (autosave.hasUnsaved()) return false;
      const songs = await songsOfBand(store, bandId, () => editing.current);
      const before: ActionState = { songs, albums: albumsRef.current, bands: bandsRef.current };
      const result = runAction(before, 'deleteBand', { bandId });
      if (!result.ok) return false;
      await commitAsk(before, result.state);
      await showWritten(before, result.state, false);
      forgetBand(bandId, before.bands ?? []);
      return true;
    } catch {
      setStatus('error');
      return false;
    } finally {
      deletingBand.current = null;
    }
  };
  // Songs held for Undo must not come back linked to a deleted band: they take its players too.
  const forgetBand = (bandId: ID, known: Band[]) => {
    deletedBandsRef.current.set(bandId, known.find((x) => x.id === bandId)?.players ?? []);
    const own = (song: Song) => keepingPlayers(song, bandId, known);
    const step = (e: Step): Step => {
      if (e.kind === 'delete') return { kind: 'delete', song: own(e.song), placed: e.placed };
      // In place: the Ask toast's Undo holds this entry.
      e.step = stepKeepingPlayers(e.step, bandId, known);
      return e;
    };
    setUndoable((list) => list.map(step));
    setRedoable((list) => list.map(step));
    setDeleted((d) => d && { song: own(d.song), placed: d.placed, text: d.text });
  };

  // Each editor change: the editor stamps updatedAt; keep the newest copy and save it on the debounce.
  const onChange = useCallback(
    (song: Song) => {
      editing.current = song;
      autosave.queue(song);
      // In two panes the list is on screen: the open song shows in it as soon as it has words.
      if (split && !isBlankSong(song)) setEntries((list) => upsertEntry(list, song, song.updatedAt));
    },
    [autosave, split],
  );

  const openAlbum = albums.find((a) => a.id === openAlbumId) ?? null;
  const notice = albumToast ?? (deleted ? { text: deleted.text, onUndo } : shareNote ? { text: shareNote } : null);

  // While Settings is up, screen readers skip the panes underneath.
  const hidden = settingsOpen || bandsOverSong ? ({ importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const) : {};

  const bandsScreen = bandsView ? (
    <BandsScreen
      bands={bands}
      entries={entries}
      bandId={bandsView.bandId}
      openId={split ? open?.id : null}
      backLabel={bandsOverSong ? 'Song' : 'My Songs'}
      onBack={bandsBack}
      onOpenBand={(bandId) => setBandsView((v) => v && { ...v, bandId })}
      onOpenSong={openFromBands}
      onBandAction={runBandAction}
      onDeleteBand={removeBand}
      onAskPlayers={helperOn ? askForPlayers : undefined}
    />
  ) : null;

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
                    {/* My Songs stays mounted under the album screens, so Back finds it where it was left. */}
                    <LibraryScreen albums={albums} view={view} onView={setView} onOpenAlbum={setOpenAlbumId} onOpenAlbums={() => setAlbumsOpen(true)} onOpenDemos={() => setDemosOpen(true)} bandCount={bands.length} onOpenBands={() => setBandsView({ bandId: null, overSong: false })} onAddToAlbum={addToAlbum} entries={entries} loaded={loaded} status={status} now={now} onNew={onNew} onOpen={(id) => void onOpen(id)} onDelete={onDelete} onCheckUpdate={onCheckUpdate} updateReady={offerUpdate} onInstallUpdate={onUpdateNow} onBackup={onBackup} onRestore={onRestore} onImportText={() => setImportOpen(true)} onOpenSettings={() => setSettingsOpen(true)} openId={split ? open?.id : null} notice={albumsOpen || demosOpen || openAlbum || bandsView ? null : notice} covered={albumsOpen || demosOpen || !!openAlbum || !!bandsView} history={{ canUndo: undoable.length > 0, canRedo: redoable.length > 0, onUndo, onRedo }} onAsk={openAsk} />
                    {albumsOpen ? (
                      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal={!openAlbum}>
                        <AlbumsScreen albums={albums} entries={entries} onBack={() => setAlbumsOpen(false)} onOpenAlbum={setOpenAlbumId} />
                      </View>
                    ) : null}
                    {demosOpen ? (
                      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal={!openAlbum}>
                        <DemosScreen entries={entries} openId={split ? open?.id : null} onBack={() => setDemosOpen(false)} onOpenSong={(id) => void onOpen(id)} />
                      </View>
                    ) : null}
                    {openAlbum ? (
                      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
                        <AlbumScreen album={openAlbum} entries={entries} now={now} openId={split ? open?.id : null} notice={notice} onBack={() => setOpenAlbumId(null)} onOpenSong={(id) => void onOpen(id)} onAction={runAlbumAction} onDelete={() => removeAlbum(openAlbum)} />
                      </View>
                    ) : null}
                    {bandsScreen ? (
                      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
                        {bandsScreen}
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {open ? (
                  <View style={styles.root} {...hidden}>
                    {/* `open` changes only when the app itself replaces the song (a helper change, an Undo), never per keystroke:
                        a keystroke would remount the editor and lose the cursor. */}
                    <EditorScreen key={`${open.id}:${open.updatedAt}:${soundOpens}`} initial={open} status={status} onChange={onChange} onBack={goLibrary} versions={{ list: () => store.listVersions(open.id), save: (v) => store.saveVersion(open.id, v) }} hideBack={split} backTo={bandsView ? 'Bands' : openAlbum ? 'Album' : demosOpen ? 'Demos' : albumsOpen ? 'Albums' : 'My Songs'} column={columnFor(layout)} onAddToAlbum={() => addToAlbum(open.id)} onEditBand={openBandFromCard} onAskBand={helperOn ? askForSongBand : undefined} initialMode={editorMode} onModeChange={setEditorMode} heal={heal} askHistory={{ canUndo: !!editorUndo, canRedo: !!editorRedo, onUndo: onEditorAskUndo, onRedo: onEditorAskRedo }} bands={bands} onBandAction={runBandAction} otherSongs={entries.filter((e) => e.id !== open.id)} />
                  </View>
                ) : split ? (
                  <View style={[styles.root, styles.none]} testID="no-song-open" {...hidden}>
                    <Text style={styles.noneText}>Pick a song, or start a new one.</Text>
                  </View>
                ) : null}
                {/* Phone, from the Band card: over the song, which stays mounted, so it keeps its place. */}
                {bandsOverSong ? (
                  <View style={[StyleSheet.absoluteFill, styles.root]} accessibilityViewIsModal>
                    {bandsScreen}
                  </View>
                ) : null}
                {/* Over the panes, which stay mounted underneath, so an open song keeps its place. */}
                {settingsOpen ? (
                  <View style={[StyleSheet.absoluteFill, styles.root]} accessibilityViewIsModal>
                    <SettingsScreen onBack={() => setSettingsOpen(false)} songs={entries} onOpenSound={(id) => void onOpenSound(id)} />
                  </View>
                ) : null}
              </View>
            </LayoutAnimationConfig>
            <ImportTextSheet open={importOpen} onClose={() => setImportOpen(false)} onAdd={onImportText} />
            {/* My Songs shows the Apply toast; where it is covered, the toast and its Undo show here. */}
            {albumToast?.fromAsk && (bandsView || (!split && open)) ? <Toast text={albumToast.text} onUndo={albumToast.onUndo} /> : null}
            <AddToAlbumSheet visible={addOpen} songId={addToId} albums={albums} onAction={runAlbumAction} onClose={() => setAddOpen(false)} />
            {helperOn ? <AskSheet open={askOpen} prefill={askPrefill} onClose={() => setAskOpen(false)} onAsk={onAskRun} onApply={onAskApply} /> : null}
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
