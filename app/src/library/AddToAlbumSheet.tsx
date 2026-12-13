import {
  albumsWithSong,
  cleanAlbumName,
  sortAlbums,
} from "@verses-and-vinyl/domain";
import type { Album, ID } from "@verses-and-vinyl/domain";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { OnAlbumAction } from "../store/actions";
import { AddToAlbumIcon, CheckIcon, PlusIcon } from "../ui/icons";
import { Sheet, SheetScrollView } from "../ui/Sheet";
import { TextField } from "../ui/TextField";
import { color } from "../ui/theme";
import { AlbumCover } from "./AlbumCover";

/** The editor's header button: opens "Add to album" for the open song. */
export function AddToAlbumButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      testID="add-to-album"
      accessibilityRole="button"
      accessibilityLabel="Add to album"
      accessibilityHint="Pick the albums for this song"
    >
      <AddToAlbumIcon color={color.ink} sleeve={color.pink} page={color.page} size={24} />
    </Pressable>
  );
}

interface Props {
  visible: boolean;
  songId: ID | null;
  albums: Album[];
  /** Each tick (`addToAlbum`, `removeFromAlbum`) and a new album (`createAlbum`): the app runs it and saves what changed. */
  onAction: OnAlbumAction;
  onClose: () => void;
}

/** Add to album: every album with a tick when the song is on it, and a last row that makes a new album. */
export function AddToAlbumSheet({
  visible,
  songId,
  albums,
  onAction,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const on = new Set(
    songId ? albumsWithSong(albums, songId).map((a) => a.id) : [],
  );
  const canAdd = cleanAlbumName(name) !== "";

  const toggle = (album: Album) => {
    if (!songId) return;
    if (on.has(album.id))
      onAction("removeFromAlbum", { albumId: album.id, songId });
    else onAction("addToAlbum", { albumId: album.id, songIds: [songId] });
  };
  const add = () => {
    if (!songId || !canAdd) return;
    onAction("createAlbum", { name: cleanAlbumName(name), songIds: [songId] });
    setName("");
    setMaking(false);
  };
  const close = () => {
    setMaking(false);
    setName("");
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      maxHeight={0.8}
      avoidKeyboard
      closeLabel="Close"
      scrimTestID="add-to-album-backdrop"
      style={styles.sheet}
    >
      <View
        style={[styles.inner, { paddingBottom: 20 + insets.bottom }]}
        testID="add-to-album-sheet"
      >
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Add to album
          </Text>
          <Pressable
            style={styles.done}
            onPress={close}
            accessibilityRole="button"
            testID="add-to-album-done"
          >
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <SheetScrollView
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        >
          {sortAlbums(albums).map((album) => {
            const ticked = on.has(album.id);
            return (
              <Pressable
                key={album.id}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                onPress={() => toggle(album)}
                testID="album-option"
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ticked }}
                // react-native-web doesn't turn accessibilityState into aria-checked.
                aria-checked={ticked}
                accessibilityLabel={album.name}
              >
                <AlbumCover
                  albumColor={album.color}
                  name={album.name}
                  size={36}
                />
                <Text style={styles.name} numberOfLines={1}>
                  {album.name}
                </Text>
                <View style={styles.tick}>
                  {ticked ? <CheckIcon color={color.pink} size={22} /> : null}
                </View>
              </Pressable>
            );
          })}
          {making ? (
            <View style={styles.make}>
              <TextField
                boxStyle={styles.field}
                value={name}
                onChangeText={setName}
                placeholder="Album name"
                accessibilityLabel="Album name"
                testID="new-album-name"
                autoFocus
                maxLength={80}
                returnKeyType="done"
                onSubmitEditing={add}
              />
              <Pressable
                style={[styles.add, !canAdd && styles.addOff]}
                onPress={add}
                disabled={!canAdd}
                testID="new-album-add"
                accessibilityRole="button"
                accessibilityState={{ disabled: !canAdd }}
              >
                <Text style={styles.addText}>Add</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => setMaking(true)}
              testID="new-album"
              accessibilityRole="button"
              accessibilityLabel="New album"
            >
              <View style={styles.plus}>
                <PlusIcon color={color.pink} size={20} />
              </View>
              <Text style={styles.name}>New album…</Text>
            </Pressable>
          )}
        </SheetScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor: color.pressed },
  sheet: {
    backgroundColor: color.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  inner: { paddingTop: 8, paddingHorizontal: 18, flexShrink: 1 },
  grab: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.grab,
    alignSelf: "center",
    marginBottom: 8,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 10,
  },
  title: { flex: 1, fontSize: 20, fontWeight: "800", color: color.ink },
  done: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: color.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { fontSize: 17, fontWeight: "800", color: "#FFFFFF" },
  list: { gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: color.border,
    backgroundColor: "#FFFFFF",
  },
  name: { flex: 1, fontSize: 16, fontWeight: "800", color: color.ink },
  tick: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  plus: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: color.pinkSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  make: { flexDirection: "row", alignItems: "center", gap: 8 },
  field: { flex: 1 },
  add: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: color.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  addOff: { opacity: 0.35 },
  addText: { fontSize: 17, fontWeight: "800", color: color.onAccent },
});
