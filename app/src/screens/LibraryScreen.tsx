import { albumTracks, displayTitle, sortAlbums, songsInView } from '@verses-and-vinyl/domain';
import type { Album, ID, SongView } from '@verses-and-vinyl/domain';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readBuildInfo } from '../build/buildInfo';
import { buildLabel } from '../build/buildLabel';
import type { SaveStatus } from '../library/autosave';
import { AlbumCover } from '../library/AlbumCover';
import { coverLetter, coverStyle, librarySubtitle, rowMeta, trackCountLabel } from '../library/library';
import type { SongEntry } from '../store';
import { HistoryButtons } from '../editor/HistoryButtons';
import { AskButton } from '../helper/AskButton';
import { MAKE_ALBUM_TEXT } from '../helper/askModel';
import { useHelperEnabled } from '../helper/useHelper';
import { bandCountLabel } from '../library/bandList';
import { demoCountLabel } from '../music/demoLibrary';
import { DemoMark } from '../music/DemoMark';
import { useDemoCounts } from '../music/useDemos';
import { useMusicEnabled } from '../music/useMusic';
import { DotGrid } from '../ui/DotGrid';
import { BandIcon, GearIcon, PlayIcon, PlusIcon, SparkIcon, TrashIcon } from '../ui/icons';
import { COLUMN, cardShadow, color, line, radius } from '../ui/theme';
import { Toast } from '../ui/Toast';

const BUILD_LABEL = buildLabel(readBuildInfo());

interface Props {
  entries: SongEntry[];
  albums: Album[];
  /** The chip that is on: All songs, Recent or New. */
  view: SongView;
  onView: (view: SongView) => void;
  /** A tap on an album cover. */
  onOpenAlbum: (id: ID) => void;
  /** The Albums header or See all: opens the screen with every album. */
  onOpenAlbums: () => void;
  /** The Demos row or menu item: opens every demo, grouped by song (#185). */
  onOpenDemos?: () => void;
  /** How many bands are saved, for the Bands row. */
  bandCount: number;
  /** The Bands row or menu item: opens every saved band (#215). */
  onOpenBands: () => void;
  /** A long-press on a song row: opens Add to album. */
  onAddToAlbum: (id: ID) => void;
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
  /** "Bring songs back in": opens the file picker and imports. Resolves with a line to show, or null (cancelled). */
  onRestore: () => Promise<string | null>;
  /** "Add a song from text" (#263): opens its sheet. */
  onImportText: () => void;
  /** Two panes: the song open on the right, highlighted in the list. */
  openId?: ID | null;
  /** The gear in the header: opens Settings. */
  onOpenSettings: () => void;
  /** A toast from the app (a deleted song with Undo, a share note). Drawn here, above the fixed version line. */
  notice?: { text: string; onUndo?: () => void } | null;
  /** True while the Albums screen or an album covers My Songs: the list keeps its scroll offset for when it shows again. */
  covered?: boolean;
  /** Undo and Redo of deletes, in the title row as in the editor (owner, 2026-12-12). */
  history?: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };
  /** Opens the Ask sheet, with the box pre-filled when given text (epic #137, #148). Only called when the helper is on. */
  onAsk?: (text?: string) => void;
}

const NOTE_MS = 3000;
/** Below this title-row width, the large title is smaller and has no spark. */
const NARROW_HEAD = 400;
const VIEWS: { view: SongView; chip: string; label: string; empty: string }[] = [
  { view: 'singles', chip: 'Singles', label: 'Singles', empty: 'Every song is on an album. Tap All to see them all.' },
  { view: 'recent', chip: 'Recent', label: 'Recent', empty: 'No songs edited in the last 14 days.' },
  { view: 'new', chip: 'New', label: 'New', empty: 'No new songs in the last 14 days.' },
  { view: 'all', chip: 'All', label: 'All songs', empty: '' },
];
/** How far the list scrolls before the large title is fully small (about the subtitle's height). */
const COLLAPSE = 56;
/** The small title is 22 px: 40 px times this scale. */
const SMALL_TITLE = 0.55;
/** The gap between the version line and a toast. */
const TOAST_GAP = 12;
/** The menu card's top edge, under the menu button of the large title row. */
const MENU_TOP = 76;

/** "My Songs": the new-song button and the songs, newest edit first (prototype `libHTML`). */
export function LibraryScreen({ entries, albums, view, onView, onOpenAlbum, onOpenAlbums, onOpenDemos, bandCount, onOpenBands, onAddToAlbum, loaded, status, now, onNew, onOpen, onDelete, onCheckUpdate, updateReady, onInstallUpdate, onBackup, onRestore, onImportText, openId, onOpenSettings, notice, history, onAsk, covered = false }: Props) {
  // The helper's entry points: nothing renders unless the switch is on and a key is saved.
  const helperOn = useHelperEnabled() && !!onAsk;
  // Song demos (#185): the marks, the Demos row and the menu item show only when Song demos is on (epic #168 R1).
  const demosOn = useMusicEnabled() && !!onOpenDemos;
  const counts = useDemoCounts();
  const insets = useSafeAreaInsets();
  // The title row and the version line stay on screen; only the songs scroll between them.
  // The large title gets small as the list scrolls, like a native large title. With Reduce Motion on, it stays large.
  const reduced = useReducedMotion();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const headStyle = useAnimatedStyle(() => ({
    paddingTop: reduced ? 26 : interpolate(scrollY.value, [0, COLLAPSE], [26, 8], Extrapolation.CLAMP),
    borderBottomColor: scrollY.value > 2 ? color.border : 'transparent',
  }));
  const titleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : interpolate(scrollY.value, [0, COLLAPSE], [1, SMALL_TITLE], Extrapolation.CLAMP) }],
  }));
  // A screen over My Songs (Albums, an album) must not move it. On the web the list keeps its place by itself; on iOS
  // the owner saw it go back (2026-12-13), so keep the offset when a screen covers it and put it back when it leaves.
  const list = useRef<FlatList<SongEntry>>(null);
  const keptOffset = useRef<number | null>(null);
  useEffect(() => {
    if (covered) {
      keptOffset.current = scrollY.value;
      return;
    }
    const offset = keptOffset.current;
    keptOffset.current = null;
    if (offset === null) return;
    // Always scroll: the shared value can lag behind the list, and a scroll to the same offset does nothing.
    const frame = requestAnimationFrame(() => list.current?.scrollToOffset({ offset, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [covered, scrollY]);
  const [footHeight, setFootHeight] = useState(0);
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
  const [menuOpen, setMenuOpen] = useState(false);
  // The menu opens just under the menu button, which sits higher once the title is small.
  const [menuTop, setMenuTop] = useState(MENU_TOP);
  const openMenu = () => {
    setMenuTop(!reduced && scrollY.value >= COLLAPSE ? MENU_TOP - 18 : MENU_TOP);
    setMenuOpen(true);
  };
  // What a menu action is doing ("Backing up…") or found, shown in a toast.
  const [busy, setBusy] = useState<string | null>(null);
  const [menuNote, setMenuNote] = useState<string | null>(null);
  const menuTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(menuTimer.current), []);
  const showNote = (said: string | null) => {
    clearTimeout(menuTimer.current);
    setMenuNote(said);
    if (said) menuTimer.current = setTimeout(() => setMenuNote(null), NOTE_MS);
  };
  // A ref, not the state: two taps in one frame would both see busy null.
  const menuBusy = useRef(false);
  const runMenu = async (busyText: string | null, action: () => Promise<string | null>) => {
    setMenuOpen(false);
    if (menuBusy.current) return;
    menuBusy.current = true;
    showNote(null);
    setBusy(busyText);
    const said = await action();
    menuBusy.current = false;
    if (!mounted.current) return;
    setBusy(null);
    showNote(said);
  };
  const backUp = () => runMenu('Backing up…', onBackup);
  // No "busy" line while the picker is up; the import itself is quick.
  const restore = () => runMenu(null, onRestore);
  const checkUpdate = async () => {
    clearTimeout(noteTimer.current);
    setNote('Checking for an update…');
    const said = await onCheckUpdate();
    if (!mounted.current) return;
    setNote(said);
    noteTimer.current = setTimeout(() => setNote(null), NOTE_MS);
  };
  // The list pane on a tablet is narrow: the title gets smaller and the spark goes, so Undo, Redo and the menu fit.
  const [headWidth, setHeadWidth] = useState(COLUMN);
  const compact = headWidth < NARROW_HEAD;
  // The list and the album row are worked out when their inputs change, not for each row.
  const shown = useMemo(() => songsInView(view, entries, now, albums), [view, entries, now, albums]);
  const covers = useMemo(() => sortAlbums(albums).map((album) => ({ album, count: albumTracks(album, entries).length })), [albums, entries]);
  const viewInfo = VIEWS.find((v) => v.view === view) ?? VIEWS[0]!;
  const demoTotals = useMemo(() => {
    let songs = 0;
    let demos = 0;
    for (const e of entries) {
      const n = counts.get(e.id) ?? 0;
      if (n) {
        songs++;
        demos += n;
      }
    }
    return { songs, demos };
  }, [entries, counts]);
  const titleBar = (
    <Animated.View style={[styles.head, headStyle]} testID="library-head">
      <View style={[styles.titleRow, styles.headColumn]} onLayout={(e) => setHeadWidth(e.nativeEvent.layout.width)}>
        {/* The title and its tilted spark get small together (prototype `.lh`). */}
        <Animated.View style={[styles.titleGroup, titleStyle]}>
          <Text style={[styles.h1, compact && styles.h1Compact]} accessibilityRole="header">
            My Songs
          </Text>
          {compact ? null : (
            <View style={styles.titleSpark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <SparkIcon color={color.sparkTitle} size={30} />
            </View>
          )}
        </Animated.View>
        <View style={styles.headButtons}>
          {helperOn ? <AskButton testID="ask-open" onPress={() => onAsk?.()} /> : null}
          {history ? <HistoryButtons canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.onUndo} onRedo={history.onRedo} what="delete" /> : null}
          <Pressable
            style={({ pressed }) => [styles.menuButton, (pressed || menuOpen) && styles.menuButtonOn]}
            onPress={openMenu}
            testID="menu"
            accessibilityRole="button"
            accessibilityLabel="Menu"
            hitSlop={6}
          >
            <View style={styles.bar} />
            <View style={styles.bar} />
            <View style={styles.bar} />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
  const header = (
    <View>
      <Text style={styles.sub}>{librarySubtitle(entries.length, status)}</Text>
      <View style={styles.chips}>
        {VIEWS.map((v) => (
          <Pressable
            key={v.view}
            style={[styles.chip, v.view === view && styles.chipOn]}
            onPress={() => onView(v.view)}
            testID={`view-${v.view}`}
            accessibilityRole="button"
            accessibilityState={{ selected: v.view === view }}
            aria-selected={v.view === view}
          >
            <Text style={[styles.chipText, v.view === view && styles.chipTextOn]}>{v.chip}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable style={styles.new} onPress={onNew} testID="new-song" accessibilityRole="button">
        <View style={styles.plus}>
          <PlusIcon color={color.pink} size={26} />
        </View>
        <View>
          <Text style={styles.newTitle}>New song</Text>
          <Text style={styles.newSmall}>Blank page. Your words.</Text>
        </View>
      </Pressable>
      <View style={styles.links}>
        {demosOn && demoTotals.songs ? (
          <Pressable style={({ pressed }) => [styles.demos, pressed && styles.demosPressed]} onPress={onOpenDemos} testID="demos-row" accessibilityRole="button" accessibilityLabel={`Demos, ${demoCountLabel(demoTotals.demos)}. Open`}>
            <View style={styles.demosIcon}>
              <PlayIcon color="#FFFFFF" size={18} />
            </View>
            <View style={styles.demosText}>
              <Text style={styles.demosTitle}>Demos</Text>
              <Text style={styles.demosSmall}>{`${demoCountLabel(demoTotals.demos)} of ${demoTotals.songs === 1 ? '1 song' : `${demoTotals.songs} songs`}`}</Text>
            </View>
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        ) : null}
        <Pressable style={({ pressed }) => [styles.demos, pressed && styles.demosPressed]} onPress={onOpenBands} testID="bands-row" accessibilityRole="button" accessibilityLabel={`Bands, ${bandCountLabel(bandCount)}. Open`}>
          <View style={styles.bandsIcon}>
            <BandIcon color={color.ink} size={20} />
          </View>
          <View style={styles.demosText}>
            <Text style={styles.demosTitle}>Bands</Text>
            <Text style={styles.demosSmall}>{bandCountLabel(bandCount)}</Text>
          </View>
          <Text style={styles.seeAll}>See all</Text>
        </Pressable>
      </View>
      {covers.length || helperOn ? (
        <View style={styles.albums} testID="albums-row">
          <Pressable style={styles.albumsHead} onPress={onOpenAlbums} disabled={!covers.length} testID="albums-header" accessibilityRole="button" accessibilityLabel={`Albums, ${covers.length}. See all`}>
            <Text style={styles.albumsTitle}>{covers.length ? `Albums · ${covers.length}` : 'Albums'}</Text>
            {covers.length ? (
              <Pressable onPress={onOpenAlbums} testID="albums-see-all" accessibilityRole="button" accessibilityLabel="See all albums" hitSlop={8}>
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            ) : null}
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.covers} contentContainerStyle={styles.coversInner}>
            {covers.map(({ album, count }) => (
              <Pressable key={album.id} onPress={() => onOpenAlbum(album.id)} testID="album-cover" accessibilityRole="button" accessibilityLabel={`Open album ${album.name}`} accessibilityHint={trackCountLabel(count)}>
                <AlbumCover albumColor={album.color} name={album.name} size={96} showName />
                <Text style={styles.coverCount}>{trackCountLabel(count)}</Text>
              </Pressable>
            ))}
            {helperOn ? (
              <Pressable onPress={() => onAsk?.(MAKE_ALBUM_TEXT)} testID="ask-cover" accessibilityRole="button" accessibilityLabel="Ask the helper to make an album">
                <View style={styles.askCover}>
                  <SparkIcon color={color.pink} size={30} />
                  <Text style={styles.askCoverText}>Ask</Text>
                </View>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      ) : null}
      {entries.length ? <Text style={styles.lbl}>{viewInfo.label}</Text> : null}
    </View>
  );
  return (
    <View style={styles.page}>
      <DotGrid />
      {titleBar}
      <Animated.FlatList
        ref={list}
        testID="library"
        style={styles.list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.column}
        data={shown}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
        ListEmptyComponent={
          !loaded ? undefined : entries.length ? (
            <View style={styles.empty} testID="view-empty">
              <Text style={styles.emptyText}>{viewInfo.empty}</Text>
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No songs yet</Text>
              <Text style={styles.emptyText}>Tap New song and write your first line.</Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const title = displayTitle(item);
          const cover = coverStyle(item.id);
          const demoCount = counts.get(item.id) ?? 0;
          return (
            <View style={[styles.card, item.id === openId && styles.cardOn]} testID="song-row">
              <Pressable style={styles.open} aria-selected={item.id === openId} onPress={() => onOpen(item.id)} onLongPress={() => onAddToAlbum(item.id)} accessibilityRole="button" accessibilityLabel={demoCount ? `Open ${title}, ${demoCountLabel(demoCount)}` : `Open ${title}`} accessibilityHint="Long-press to add to an album">
                <View style={[styles.cover, { backgroundColor: cover.bg, transform: [{ rotate: `${cover.tilt}deg` }] }]}>
                  <Text style={[styles.coverText, { color: cover.fg }]}>{coverLetter(item)}</Text>
                </View>
                <View style={styles.txt}>
                  <View style={styles.titleLine}>
                    <Text style={[styles.t1, styles.t1Shrink]} numberOfLines={1}>
                      {title}
                    </Text>
                    {demoCount ? <DemoMark count={demoCount} /> : null}
                  </View>
                  {item.parts !== undefined ? (
                    <Text style={styles.t2} numberOfLines={1} testID="song-first-line">
                      {item.firstLine || 'No lyrics yet'}
                    </Text>
                  ) : null}
                  <Text style={styles.t3} numberOfLines={1} testID="song-meta">
                    {rowMeta(item, now)}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.del, pressed && styles.delPressed]}
                hitSlop={8}
                onPress={() => onDelete(item.id)}
                testID="delete-song"
                accessibilityRole="button"
                accessibilityLabel={`Delete ${title}`}
              >
                <TrashIcon color={color.danger} size={20} />
              </Pressable>
            </View>
          );
        }}
      />
      <View style={[styles.foot, { paddingBottom: insets.bottom + 10 }]} onLayout={(e) => setFootHeight(e.nativeEvent.layout.height)} testID="library-foot">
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
      {menuOpen ? (
        <View style={StyleSheet.absoluteFill} testID="menu-sheet">
          <Pressable style={styles.scrim} onPress={() => setMenuOpen(false)} accessibilityRole="button" accessibilityLabel="Close menu" />
          <View style={[styles.menuColumn, { paddingTop: menuTop }]} pointerEvents="box-none">
            <View style={styles.menu} accessibilityRole="menu">
              <Pressable
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                onPress={() => {
                  setMenuOpen(false);
                  onImportText();
                }}
                testID="import-open"
                accessibilityRole="menuitem"
              >
                <Text style={styles.itemTitle}>Add a song from text</Text>
                <Text style={styles.itemSmall}>Paste from Suno, a ChordPro chart or lyrics.</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed, !entries.length && styles.itemOff]}
                onPress={backUp}
                disabled={!entries.length}
                testID="backup"
                accessibilityRole="menuitem"
                accessibilityState={{ disabled: !entries.length }}
              >
                <Text style={styles.itemTitle}>Back up my songs</Text>
                <Text style={styles.itemSmall}>{entries.length ? 'One zip of every song, to keep anywhere.' : 'Write a song first.'}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                onPress={restore}
                testID="restore"
                accessibilityRole="menuitem"
              >
                <Text style={styles.itemTitle}>Bring songs back in</Text>
                <Text style={styles.itemSmall}>From a backup zip, song files or ChordPro files.</Text>
              </Pressable>
              {demosOn ? (
                <Pressable
                  style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                  onPress={() => {
                    setMenuOpen(false);
                    onOpenDemos?.();
                  }}
                  testID="demos-menu"
                  accessibilityRole="menuitem"
                >
                  <Text style={styles.itemTitle}>Demos</Text>
                  <Text style={styles.itemSmall}>Every demo, by song.</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                onPress={() => {
                  setMenuOpen(false);
                  onOpenBands();
                }}
                testID="bands-menu"
                accessibilityRole="menuitem"
              >
                <Text style={styles.itemTitle}>Bands</Text>
                <Text style={styles.itemSmall}>Your saved bands.</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.item, styles.itemRow, pressed && styles.itemPressed]}
                onPress={() => {
                  setMenuOpen(false);
                  onOpenSettings();
                }}
                testID="settings-button"
                accessibilityRole="menuitem"
                accessibilityLabel="Settings"
              >
                <GearIcon color={color.ink} size={22} />
                <View style={styles.itemText}>
                  <Text style={styles.itemTitle}>Settings</Text>
                  <Text style={styles.itemSmall}>The song helper and your key.</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
      {busy || menuNote ? <Toast text={busy ?? menuNote ?? ''} bottom={footHeight + TOAST_GAP} /> : notice ? <Toast text={notice.text} onUndo={notice.onUndo} bottom={footHeight + TOAST_GAP} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  list: { flex: 1 },
  head: { paddingBottom: 6, borderBottomWidth: line.width, backgroundColor: color.page },
  headColumn: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', paddingHorizontal: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headButtons: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  menuButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4 },
  menuButtonOn: { backgroundColor: '#FBE3EC' },
  bar: { width: 20, height: 2.5, borderRadius: 2, backgroundColor: color.ink },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(42, 20, 56, 0.12)' },
  menuColumn: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', alignItems: 'flex-end', paddingHorizontal: 18 },
  menu: {
    width: 290,
    maxWidth: '100%',
    backgroundColor: color.card,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: color.border,
    padding: 6,
    shadowColor: color.ink,
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  item: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, gap: 3 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemText: { flex: 1, gap: 3 },
  itemPressed: { backgroundColor: color.chip },
  itemOff: { opacity: 0.45 },
  itemTitle: { fontSize: 16, fontWeight: '800', color: color.ink },
  itemSmall: { fontSize: 13, lineHeight: 18, color: color.muted },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', paddingTop: 2, paddingHorizontal: 18, paddingBottom: 28 },
  // Shrinks from its left edge, so the small title lines up with the songs.
  titleGroup: { transformOrigin: 'left center', flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleSpark: { transform: [{ rotate: '12deg' }], marginTop: 2 },
  h1Compact: { fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  h1: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -0.8, color: color.ink },
  sub: { marginTop: 6, marginBottom: 14, fontSize: 15, color: color.muted },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  chip: { minHeight: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: color.pink, borderColor: color.pink },
  chipText: { fontSize: 14, fontWeight: '800', color: color.ink },
  chipTextOn: { color: color.onAccent },
  albums: {
    backgroundColor: color.card,
    borderWidth: line.width,
    borderColor: line.color,
    borderRadius: radius.card,
    marginBottom: 26,
    paddingVertical: 14,
    overflow: 'hidden',
    ...cardShadow,
  },
  albumsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, minHeight: 32, marginBottom: 10 },
  albumsTitle: { fontSize: 16, fontWeight: '800', color: color.ink },
  seeAll: { fontSize: 14, fontWeight: '800', color: color.pink },
  covers: {},
  coversInner: { paddingHorizontal: 14, gap: 14 },
  // Same size as an album cover (96), drawn as an empty sleeve: dashed, with a spark.
  askCover: { width: 96, height: 96, borderRadius: 13.44, borderWidth: 2, borderStyle: 'dashed', borderColor: color.emptyBorder, backgroundColor: color.card, padding: 9, justifyContent: 'space-between' },
  askCoverText: { fontSize: 13, lineHeight: 16, fontWeight: '800', color: color.pink },
  coverCount: { marginTop: 6, fontSize: 12, color: color.meta },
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
  newTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 4 },
  newSmall: { color: color.pinkSoft, fontSize: 14 },
  lbl: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted, marginBottom: 6 },
  card: {
    flexDirection: 'row',
    backgroundColor: color.card,
    borderWidth: line.width,
    borderColor: line.color,
    borderRadius: radius.card,
    overflow: 'hidden',
    ...cardShadow,
  },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  // The song open on the right (two panes): the whole card, bin and all.
  cardOn: { backgroundColor: color.chip },
  cover: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  coverText: { fontSize: 26, fontWeight: '800' },
  txt: { flex: 1, minWidth: 0, gap: 3 },
  t1: { fontSize: 18, fontWeight: '800', color: color.ink },
  t1Shrink: { flexShrink: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  demos: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 60, borderRadius: 18, backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  // The Demos and Bands rows, between New song and the albums.
  links: { gap: 10, marginTop: -8, marginBottom: 24 },
  bandsIcon: { width: 36, height: 36, borderRadius: radius.tag, backgroundColor: color.otherBg, alignItems: 'center', justifyContent: 'center' },
  demosPressed: { backgroundColor: color.pressed },
  demosIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  demosText: { flex: 1, minWidth: 0 },
  demosTitle: { fontSize: 16, fontWeight: '800', color: color.ink },
  demosSmall: { fontSize: 13, color: color.meta },
  t2: { fontSize: 14, color: color.muted },
  t3: { fontSize: 12, color: color.meta },
  // Its own column behind a 2 px divider, the full height of the card (prototype `.del`; owner, 2026-12-12).
  del: { alignSelf: 'stretch', width: 56, borderLeftWidth: line.width, borderLeftColor: color.border, alignItems: 'center', justifyContent: 'center' },
  delPressed: { backgroundColor: color.pressed },
  foot: { paddingTop: 10, gap: 6, borderTopWidth: line.width, borderTopColor: line.color, backgroundColor: color.page },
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
