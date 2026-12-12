import {
  ALBUM_COLORS,
  albumTracks,
  cleanAlbumName,
  displayTitle,
  removeFromAlbum,
  renameAlbum,
  setAlbumColor,
} from "@verses-and-vinyl/domain";
import type { Album, AlbumColor, ID } from "@verses-and-vinyl/domain";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlbumCover } from "../library/AlbumCover";
import {
  ago,
  albumCover,
  stepTrack,
  trackCountLabel,
} from "../library/library";
import type { SongEntry } from "../store";
import { DotGrid } from "../ui/DotGrid";
import { BackIcon, ChevronDownIcon, ChevronUpIcon } from "../ui/icons";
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
  /** A changed album. `undoText` is the toast to show when the change can be undone. */
  onChange: (next: Album, undoText?: string) => void;
  onDelete: () => void;
  notice?: { text: string; onUndo?: () => void } | null;
}

const COLOR_NAMES: Record<AlbumColor, string> = {
  pink: "Pink",
  violet: "Violet",
  gold: "Gold",
  green: "Green",
};

/** One album: its cover, name and tracks in order. Up and Down reorder, like Arrange (no drag: works with a screen reader). */
export function AlbumScreen({
  album,
  entries,
  now,
  openId,
  onBack,
  onOpenSong,
  onChange,
  onDelete,
  notice,
}: Props) {
  const insets = useSafeAreaInsets();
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
      onChange(renameAlbum(album, draft));
    setEditing(false);
    setAsking(false);
  };
  const pick = (c: AlbumColor) => onChange(setAlbumColor(album, c));
  const move = (song: SongEntry, dir: -1 | 1) =>
    onChange(
      stepTrack(album, shownIds, song.id, dir),
      `Moved “${displayTitle(song)}”`,
    );
  const remove = (song: SongEntry) =>
    onChange(removeFromAlbum(album, song.id), `Removed from ${album.name}`);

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
      <FlatList
        testID="album-tracks"
        style={styles.list}
        contentContainerStyle={[
          styles.column,
          styles.listInner,
          { paddingBottom: 28 + insets.bottom },
        ]}
        data={tracks}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListEmptyComponent={
          <View style={styles.empty} testID="album-empty">
            <Text style={styles.emptyText}>
              No songs yet. Long-press a song in My Songs, or use Add to album
              in a song.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const title = displayTitle(item);
          return (
            <View
              style={[styles.row, item.id === openId && styles.rowOn]}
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
                accessibilityLabel={`Open ${title}`}
                testID="track-open"
              >
                <Text style={styles.t1} numberOfLines={1} testID="track-title">
                  {title}
                </Text>
                <Text style={styles.t2} numberOfLines={1}>
                  Edited {ago(item.updatedAt, now)}
                </Text>
              </Pressable>
              <IconButton
                label={`Move ${title} up`}
                disabled={index === 0}
                onPress={() => move(item, -1)}
                testID="track-up"
              >
                <ChevronUpIcon color={color.ink} size={22} />
              </IconButton>
              <IconButton
                label={`Move ${title} down`}
                disabled={index === tracks.length - 1}
                onPress={() => move(item, 1)}
                testID="track-down"
              >
                <ChevronDownIcon color={color.ink} size={22} />
              </IconButton>
              <IconButton
                label={`Remove ${title} from album`}
                onPress={() => remove(item)}
                testID="track-remove"
              >
                <Text style={styles.x}>✕</Text>
              </IconButton>
            </View>
          );
        }}
      />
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

function IconButton({
  label,
  disabled = false,
  onPress,
  testID,
  children,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
  children: ReactNode;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.icon,
        pressed && styles.pressedEdit,
        disabled && styles.off,
      ]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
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
  t2: { fontSize: 12, color: color.meta },
  icon: {
    width: 40,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { opacity: 0.35 },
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
