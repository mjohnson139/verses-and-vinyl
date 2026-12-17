import {
  ALBUM_COLORS,
  albumTracks,
  cleanAlbumName,
  displayTitle,
} from "@verses-and-vinyl/domain";
import type { Album, AlbumColor, ID } from "@verses-and-vinyl/domain";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { dropIndex, rowShift, shownTrackMove, stepOfAction } from "../library/dragReorder";
import { AlbumCover } from "../library/AlbumCover";
import {
  ago,
  albumCover,
  stepMove,
  trackCountLabel,
} from "../library/library";
import type { SongEntry } from "../store";
import type { OnAlbumAction } from "../store/actions";
import { demoCountLabel } from "../music/demoLibrary";
import { DemoMark } from "../music/DemoMark";
import { useDemoCounts } from "../music/useDemos";
import { DotGrid } from "../ui/DotGrid";
import { BackIcon } from "../ui/icons";
import { haptic } from "../ui/haptics";
import { Sheet } from "../ui/Sheet";
import { TextField } from "../ui/TextField";
import { COLUMN, color } from "../ui/theme";
import { Toast } from "../ui/Toast";

interface Props {
  album: Album;
  entries: SongEntry[];
  now: number;
  /** Two panes: the song open on the right, highlighted in the list. */
  openId?: ID | null;
  onBack: () => void;
  onOpenSong: (id: ID) => void;
  /** A change to the album, as a catalog action. `undoText` is the toast to show when the change can be undone. */
  onAction: OnAlbumAction;
  onDelete: () => void;
  notice?: { text: string; onUndo?: () => void } | null;
}

const COLOR_NAMES: Record<AlbumColor, string> = {
  pink: "Pink",
  violet: "Violet",
  gold: "Gold",
  green: "Green",
};

const ROW_H = 72;
const GAP = 10;
/** Rows are the same height, so the drop place follows from the drag distance. */
const PITCH = ROW_H + GAP;
const LONG_PRESS_MS = 350;

/** What the rows share while one is dragged: its place (-1 for none) and how far it has moved. */
interface Drag {
  active: SharedValue<number>;
  dy: SharedValue<number>;
}
const DragContext = createContext<Drag | null>(null);

/** The list cell: the dragged row's cell goes above the others. */
function Cell({
  index,
  style,
  onLayout,
  children,
}: {
  index: number;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
}) {
  const drag = useContext(DragContext)!;
  const lift = useAnimatedStyle(() => ({ zIndex: drag.active.get() === index ? 10 : 0 }));
  return (
    <Animated.View style={[style, lift]} onLayout={onLayout}>
      {children}
    </Animated.View>
  );
}

/** One album: its cover, name and tracks in order. Drag the grip (or long-press a row) to reorder; a screen reader uses Move up and Move down. */
export function AlbumScreen({
  album,
  entries,
  now,
  openId,
  onBack,
  onOpenSong,
  onAction,
  onDelete,
  notice,
}: Props) {
  const insets = useSafeAreaInsets();
  // Demos per song, worked out once for all track rows (#185).
  const demoCounts = useDemoCounts();
  const tracks = useMemo(() => albumTracks(album, entries), [album, entries]);
  const shownIds = useMemo(() => tracks.map((t) => t.id), [tracks]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);

  const openEdit = () => {
    setDraft(album.name);
    setAsking(false);
    setEditing(true);
  };
  const closeEdit = () => {
    if (cleanAlbumName(draft) && cleanAlbumName(draft) !== album.name)
      onAction("renameAlbum", { albumId: album.id, name: draft });
    setEditing(false);
    setAsking(false);
  };
  const pick = (c: AlbumColor) => onAction("setAlbumColor", { albumId: album.id, color: c });
  const moveTo = (song: SongEntry, move: { songId: ID; to: number } | null) => {
    if (move)
      onAction("moveTrack", { albumId: album.id, ...move }, `Moved “${displayTitle(song)}”`);
  };
  const step = (song: SongEntry, dir: -1 | 1) =>
    moveTo(song, stepMove(album, shownIds, song.id, dir));
  const dropTrack = (from: number, to: number) => {
    const song = tracks[from];
    if (song) moveTo(song, shownTrackMove(album, shownIds, from, to));
  };
  // One row at a time is dragged. The list scrolls only while no row is.
  const active = useSharedValue(-1);
  const dy = useSharedValue(0);
  const drag = useMemo<Drag>(() => ({ active, dy }), [active, dy]);
  const [dragging, setDragging] = useState(false);
  // The new order is on screen: the rows stop sliding.
  const order = shownIds.join(",");
  useLayoutEffect(() => {
    active.set(-1);
    dy.set(0);
  }, [order, active, dy]);
  const remove = (song: SongEntry) =>
    onAction("removeFromAlbum", { albumId: album.id, songId: song.id }, `Removed from ${album.name}`);

  const header = (
    <View>
      <View style={styles.top}>
        <AlbumCover albumColor={album.color} name={album.name} size={120} />
        <View style={styles.topText}>
          <Text
            style={styles.name}
            accessibilityRole="header"
            testID="album-title"
          >
            {album.name}
          </Text>
          <Text style={styles.count} testID="album-count">
            {trackCountLabel(tracks.length)}
          </Text>
        </View>
      </View>
      <View style={styles.buttons}>
        <Pressable
          style={({ pressed }) => [styles.edit, pressed && styles.pressedEdit]}
          onPress={openEdit}
          testID="album-edit"
          accessibilityRole="button"
        >
          <Text style={styles.editText}>Edit</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={styles.page}>
      <DotGrid />
      <View style={styles.head}>
        <View style={styles.column}>
          <Pressable
            style={({ pressed }) => [
              styles.backRow,
              pressed && styles.pressedEdit,
            ]}
            onPress={onBack}
            testID="album-back"
            accessibilityRole="button"
            accessibilityLabel="Back to My Songs"
          >
            <View style={styles.back}>
              <BackIcon color={color.ink} size={22} />
            </View>
            <Text style={styles.crumb}>My Songs</Text>
          </Pressable>
        </View>
      </View>
      <DragContext.Provider value={drag}>
      <FlatList
        testID="album-tracks"
        style={styles.list}
        scrollEnabled={!dragging}
        CellRendererComponent={Cell}
        contentContainerStyle={[
          styles.column,
          styles.listInner,
          { paddingBottom: 28 + insets.bottom },
        ]}
        data={tracks}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
        ListEmptyComponent={
          <View style={styles.empty} testID="album-empty">
            <Text style={styles.emptyText}>
              No songs yet. Long-press a song in My Songs, or use Add to album
              in a song.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <TrackRow
            item={item}
            index={index}
            count={tracks.length}
            now={now}
            on={item.id === openId}
            drag={drag}
            onOpenSong={onOpenSong}
            onRemove={remove}
            onStep={step}
            onDrop={dropTrack}
            onDragging={setDragging}
            demoCount={demoCounts.get(item.id) ?? 0}
          />
        )}
      />
      </DragContext.Provider>
      {notice ? (
        <Toast
          text={notice.text}
          onUndo={notice.onUndo}
          bottom={insets.bottom + 16}
        />
      ) : null}
      <Sheet
        visible={editing}
        onClose={closeEdit}
        avoidKeyboard
        maxHeight={0.8}
        closeLabel="Close"
        scrimTestID="album-edit-backdrop"
        style={styles.sheet}
      >
        <View
          style={[styles.sheetInner, { paddingBottom: 20 + insets.bottom }]}
          testID="album-edit-sheet"
        >
          <View style={styles.grab} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle} accessibilityRole="header">
              Edit album
            </Text>
            <Pressable
              style={styles.done}
              onPress={closeEdit}
              accessibilityRole="button"
              testID="album-edit-done"
            >
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
          <TextField
            value={draft}
            onChangeText={setDraft}
            placeholder="Album name"
            accessibilityLabel="Album name"
            testID="album-name-input"
            maxLength={80}
            returnKeyType="done"
            onSubmitEditing={closeEdit}
          />
          <View style={styles.swatches} accessibilityRole="radiogroup">
            {ALBUM_COLORS.map((c) => (
              <Pressable
                key={c}
                style={[
                  styles.swatch,
                  { backgroundColor: albumCover(c).bg },
                  c === album.color && styles.swatchOn,
                ]}
                onPress={() => pick(c)}
                testID={`swatch-${c}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: c === album.color }}
                aria-checked={c === album.color}
                accessibilityLabel={COLOR_NAMES[c]}
              />
            ))}
          </View>
          {asking ? (
            <View style={styles.ask} testID="album-delete-ask">
              <Text style={styles.askText}>
                Delete this album? The songs stay in My Songs.
              </Text>
              <View style={styles.askButtons}>
                <Pressable
                  style={styles.askDelete}
                  onPress={onDelete}
                  accessibilityRole="button"
                  testID="album-delete-confirm"
                >
                  <Text style={styles.askDeleteText}>Delete</Text>
                </Pressable>
                <Pressable
                  style={styles.askCancel}
                  onPress={() => setAsking(false)}
                  accessibilityRole="button"
                  testID="album-delete-cancel"
                >
                  <Text style={styles.askCancelText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              style={styles.delete}
              onPress={() => setAsking(true)}
              accessibilityRole="button"
              testID="album-delete"
            >
              <Text style={styles.deleteText}>Delete album</Text>
            </Pressable>
          )}
        </View>
      </Sheet>
    </View>
  );
}

interface RowProps {
  /** How many demos the song has (#185); 0 shows no mark. */
  demoCount: number;
  item: SongEntry;
  index: number;
  count: number;
  now: number;
  on: boolean;
  drag: Drag;
  onOpenSong: (id: ID) => void;
  onRemove: (song: SongEntry) => void;
  onStep: (song: SongEntry, dir: -1 | 1) => void;
  onDrop: (from: number, to: number) => void;
  onDragging: (dragging: boolean) => void;
}

interface PanParts {
  index: number;
  count: number;
  reduced: boolean;
  drag: Drag;
  mode: SharedValue<number>;
  pickUp: () => void;
  drop: (from: number, to: number) => void;
  cancel: () => void;
}

/** The drag of one row. kind 1 starts at once (the grip); kind 2 after a long-press (the row). */
function makePan(kind: 1 | 2, p: PanParts) {
  const { index, count, reduced, mode, pickUp, drop, cancel } = p;
  const { active, dy } = p.drag;
  const pan = Gesture.Pan()
    .onStart(() => {
      "worklet";
      if (mode.get() !== 0 || active.get() !== -1) return;
      mode.set(kind);
      active.set(index);
      dy.set(0);
      scheduleOnRN(pickUp);
    })
    .onUpdate((e) => {
      "worklet";
      if (mode.get() === kind) dy.set(e.translationY);
    })
    .onEnd(() => {
      "worklet";
      if (mode.get() !== kind) return;
      const to = dropIndex(index, dy.get(), PITCH, count);
      const settle = (to - index) * PITCH;
      if (reduced) {
        dy.set(settle);
        scheduleOnRN(drop, index, to);
      } else {
        dy.set(
          withTiming(settle, { duration: 120 }, () => {
            scheduleOnRN(drop, index, to);
          }),
        );
      }
    })
    .onFinalize((_e, success) => {
      "worklet";
      if (!success && mode.get() === kind) scheduleOnRN(cancel);
    });
  return kind === 1 ? pan.minDistance(0) : pan.activateAfterLongPress(LONG_PRESS_MS);
}

/** One track. The grip drags at once; a long-press anywhere on the row drags too. */
function TrackRow({
  item,
  index,
  count,
  now,
  on,
  drag,
  onOpenSong,
  onRemove,
  onStep,
  onDrop,
  onDragging,
  demoCount,
}: RowProps) {
  const title = displayTitle(item);
  const reduced = useReducedMotion();
  const { active, dy } = drag;
  // Who holds the drag: 0 nobody, 1 the grip, 2 a long-press. The two gestures never both drag.
  const mode = useSharedValue(0);
  const latest = useRef({ onDrop, onDragging });
  useEffect(() => {
    latest.current = { onDrop, onDragging };
  });

  const pickUp = useCallback(() => {
    haptic.land();
    latest.current.onDragging(true);
  }, []);
  const drop = useCallback((from: number, to: number) => {
    haptic.land();
    latest.current.onDragging(false);
    mode.set(0);
    if (from === to) {
      active.set(-1);
      dy.set(0);
    } else latest.current.onDrop(from, to);
  }, [mode, active, dy]);
  const cancel = useCallback(() => {
    latest.current.onDragging(false);
    mode.set(0);
    active.set(-1);
    dy.set(0);
  }, [mode, active, dy]);

  const pans = { index, count, reduced, drag, mode, pickUp, drop, cancel };
  // The rule takes the shared values for refs; they are read only inside the gesture.
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/refs
  const gripPan = useMemo(() => makePan(1, pans), [index, count, reduced, pickUp, drop, cancel]);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/refs
  const rowPan = useMemo(() => makePan(2, pans), [index, count, reduced, pickUp, drop, cancel]);

  const slide = useAnimatedStyle(() => {
    const from = active.get();
    if (from === index)
      return { transform: [{ translateY: dy.get() }, { scale: 1.02 }], shadowOpacity: 0.2, elevation: 6 };
    const shift =
      from < 0 ? 0 : rowShift(index, from, dropIndex(from, dy.get(), PITCH, count), PITCH);
    return {
      transform: [{ translateY: from < 0 || reduced ? shift : withTiming(shift, { duration: 140 }) }],
      shadowOpacity: 0,
      elevation: 0,
    };
  });

  return (
    <GestureDetector gesture={rowPan}>
      <Animated.View
        style={[styles.row, on && styles.rowOn, slide]}
        testID="track-row"
      >
        <Text
          style={styles.num}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {index + 1}
        </Text>
        <Pressable
          style={styles.open}
          onPress={() => onOpenSong(item.id)}
          accessibilityRole="button"
          accessibilityLabel={demoCount ? `Open ${title}, ${demoCountLabel(demoCount)}` : `Open ${title}`}
          testID="track-open"
        >
          <View style={styles.titleLine}>
            <Text style={[styles.t1, styles.t1Shrink]} numberOfLines={1} testID="track-title">
              {title}
            </Text>
            {demoCount ? <DemoMark count={demoCount} /> : null}
          </View>
          <Text style={styles.t2} numberOfLines={1}>
            Edited {ago(item.updatedAt, now)}
          </Text>
        </Pressable>
        <GestureDetector gesture={gripPan}>
          <View
            style={styles.icon}
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Reorder ${title}`}
            accessibilityHint="Drag to move. Or use the actions Move up and Move down."
            accessibilityActions={[
              { name: "moveUp", label: "Move up" },
              { name: "moveDown", label: "Move down" },
            ]}
            onAccessibilityAction={(e) => {
              const dir = stepOfAction(e.nativeEvent.actionName);
              if (dir) onStep(item, dir);
            }}
            testID="track-handle"
          >
            <Grip />
          </View>
        </GestureDetector>
        <IconButton
          label={`Remove ${title} from album`}
          onPress={() => onRemove(item)}
          testID="track-remove"
        >
          <Text style={styles.x}>✕</Text>
        </IconButton>
      </Animated.View>
    </GestureDetector>
  );
}

/** Three short lines: the grip of a row you can drag. */
function Grip() {
  return (
    <View style={styles.grip}>
      <View style={styles.gripLine} />
      <View style={styles.gripLine} />
      <View style={styles.gripLine} />
    </View>
  );
}

function IconButton({
  label,
  onPress,
  testID,
  children,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  children: ReactNode;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.icon, pressed && styles.pressedEdit]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  head: {
    paddingTop: 10,
    paddingBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: color.border,
  },
  column: {
    width: "100%",
    maxWidth: COLUMN,
    alignSelf: "center",
    paddingHorizontal: 12,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingRight: 12,
    minHeight: 44,
    borderRadius: 14,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  crumb: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: color.muted,
  },
  pressedEdit: { backgroundColor: color.pressed },
  list: { flex: 1 },
  listInner: { paddingTop: 18, paddingHorizontal: 18 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginBottom: 16,
  },
  topText: { flex: 1, gap: 6, minWidth: 0 },
  name: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: color.ink,
  },
  count: { fontSize: 15, color: color.muted },
  buttons: { flexDirection: "row", gap: 10, marginBottom: 22 },
  edit: {
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 16,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    alignItems: "center",
    justifyContent: "center",
  },
  editText: { fontSize: 16, fontWeight: "800", color: color.ink },
  empty: {
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: color.emptyBorder,
    borderRadius: 22,
    paddingVertical: 24,
    paddingHorizontal: 20,
    backgroundColor: "#fff",
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    color: color.muted,
    textAlign: "center",
  },
  row: {
    height: ROW_H,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: color.border,
    backgroundColor: color.card,
  },
  rowOn: { backgroundColor: color.chip },
  num: { width: 26, fontSize: 16, fontWeight: "800", color: color.pink },
  open: { flex: 1, minWidth: 0, gap: 3, paddingVertical: 4 },
  t1: { fontSize: 17, fontWeight: "800", color: color.ink },
  t1Shrink: { flexShrink: 1 },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  t2: { fontSize: 12, color: color.meta },
  icon: {
    width: 40,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  grip: { gap: 4, alignItems: "center" },
  gripLine: { width: 18, height: 3, borderRadius: 2, backgroundColor: color.muted },
  x: { fontSize: 16, fontWeight: "800", color: color.muted },
  sheet: {
    backgroundColor: color.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetInner: { paddingTop: 8, paddingHorizontal: 18, gap: 16 },
  grab: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.grab,
    alignSelf: "center",
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: "800", color: color.ink },
  done: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: color.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { fontSize: 17, fontWeight: "800", color: "#FFFFFF" },
  swatches: { flexDirection: "row", gap: 14 },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: "transparent",
  },
  swatchOn: { borderColor: color.ink },
  delete: {
    height: 44,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: color.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteText: { fontSize: 16, fontWeight: "800", color: color.danger },
  ask: { gap: 10 },
  askText: { fontSize: 15, lineHeight: 21, color: color.ink },
  askButtons: { flexDirection: "row", gap: 10 },
  askDelete: {
    flex: 1,
    height: 44,
    borderRadius: 16,
    backgroundColor: color.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  askDeleteText: { fontSize: 16, fontWeight: "800", color: color.onAccent },
  askCancel: {
    flex: 1,
    height: 44,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: color.border,
    alignItems: "center",
    justifyContent: "center",
  },
  askCancelText: { fontSize: 16, fontWeight: "800", color: color.ink },
});
