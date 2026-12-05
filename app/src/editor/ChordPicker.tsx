import { keyChords } from "@verses-and-vinyl/domain";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { Sheet, SheetScrollView } from "../ui/Sheet";
import { color } from "../ui/theme";
import {
  QUALITIES,
  ROOTS,
  letterContext,
  pickerChordsLabel,
} from "./chordMode";

type Context = ReturnType<typeof letterContext>;

/** What the picker is open for. */
export interface PickerOpen {
  /** Changes for each letter it opens on: the root and ending start empty again (prototype `tapChar`). */
  key: string;
  /** "Swap chord" when swapping, else "Drop a chord". */
  swapping: boolean;
  context: Context;
}

interface Props {
  /** Open for a letter, or null when closed. Closing plays out with the last letter's content. */
  open: PickerOpen | null;
  /** "In this song" (`usedChords`). */
  used: readonly string[];
  songKey: string | undefined;
  onPlace: (symbol: string) => void;
  onClose: () => void;
  /** Written on the UI thread as the sheet moves: 0 closed, 1 open. The screen folds its header and scrolls the song with it. */
  progress?: SharedValue<number>;
}

/** "on <word with the letter marked>" or "at the end of the line" (prototype `ctxHTML`). */
export function LetterContext({
  context,
  dark,
}: {
  context: Context;
  dark?: boolean;
}) {
  if (context.isEnd) return <Text>at the end of the line</Text>;
  return (
    <Text>
      {"on "}
      <Text style={[styles.word, dark && styles.wordDark]}>
        {context.before}
        <Text style={dark ? styles.markDark : styles.mark}>{context.ch}</Text>
        {context.after}
      </Text>
    </Text>
  );
}

/**
 * The chord picker: a bottom sheet over a scrim. Pick from the chords already
 * in the song, the key's chords, or build a root plus an ending. The root and
 * ending start empty for each letter (prototype `tapChar` resets `root` and
 * `qual`).
 */
export function ChordPicker({
  open,
  used,
  songKey,
  onPlace,
  onClose,
  progress,
}: Props) {
  const [root, setRoot] = useState<string | null>(null);
  const [quality, setQuality] = useState("");
  // The last letter it was open for, so closing can play out with its content.
  const [last, setLast] = useState<PickerOpen | null>(open);
  if (open && open !== last) {
    if (open.key !== last?.key) {
      setRoot(null);
      setQuality("");
    }
    setLast(open);
  }
  const shown = open ?? last;
  if (!shown) return null;
  const { swapping, context } = shown;
  const built = root ? root + quality : "";
  const chip = (symbol: string, hot?: boolean) => (
    <Pressable
      key={symbol}
      style={[styles.chip, hot && styles.chipHot, !hot && styles.gridChip]}
      onPress={() => onPlace(symbol)}
      testID="chord-chip"
      accessibilityRole="button"
      accessibilityLabel={symbol}
    >
      {/* Six to a row leaves a phone about 46 pt: "Cadd9" shrinks a little rather than wrap. */}
      <Text
        style={[styles.chipText, hot && styles.chipTextHot]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {symbol}
      </Text>
    </Pressable>
  );
  const mini = (
    label: string,
    on: boolean,
    press: () => void,
    testID: string,
  ) => (
    <Pressable
      key={label}
      style={[styles.mini, on && styles.miniOn]}
      onPress={press}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[styles.miniText, on && styles.miniTextOn]}>{label}</Text>
    </Pressable>
  );
  return (
    <Sheet
      visible={open !== null}
      onClose={onClose}
      progress={progress}
      maxHeight={0.55}
      closeLabel="Close chord picker"
      style={styles.sheet}
    >
      <SheetScrollView
        contentContainerStyle={styles.sheetInner}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel="Chord picker"
        testID="chord-picker"
      >
        <View style={styles.grab} />
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} accessibilityRole="header">
              {swapping ? "Swap chord" : "Drop a chord"}
            </Text>
            <Text style={styles.context}>
              <LetterContext context={context} />
            </Text>
          </View>
          <Pressable
            style={styles.close}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
        {used.length ? (
          <View>
            <Text style={styles.label}>In this song</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.row}
            >
              {used.map((s) => chip(s, true))}
            </ScrollView>
          </View>
        ) : null}
        <View>
          <Text style={styles.label}>{pickerChordsLabel(songKey)}</Text>
          <View style={styles.grid}>
            {keyChords(songKey).map((s) => chip(s))}
          </View>
        </View>
        <View>
          <Text style={styles.label}>Build your own</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.row, styles.rowGap]}
          >
            {ROOTS.map((r) =>
              mini(r, root === r, () => setRoot(r), "picker-root"),
            )}
          </ScrollView>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.row}
          >
            {QUALITIES.map(([q, label]) =>
              mini(label, quality === q, () => setQuality(q), "picker-quality"),
            )}
          </ScrollView>
        </View>
        <Pressable
          style={[styles.place, !built && styles.placeOff]}
          disabled={!built}
          onPress={() => onPlace(built)}
          testID="picker-place"
          accessibilityRole="button"
          accessibilityState={{ disabled: !built }}
        >
          <Text style={[styles.placeText, !built && styles.placeTextOff]}>
            {built ? `Place ${built}` : "Pick a root note first"}
          </Text>
        </Pressable>
      </SheetScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetInner: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 12,
  },
  grab: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.grab,
    alignSelf: "center",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headText: { flex: 1 },
  title: { fontSize: 20, lineHeight: 22, fontWeight: "800", color: color.ink },
  context: { fontSize: 14, color: color.muted, marginTop: 3 },
  word: { fontWeight: "700", color: color.ink },
  wordDark: { color: "#fff" },
  mark: { backgroundColor: color.highlight, color: color.chorusInk },
  markDark: { backgroundColor: color.pink, color: "#fff" },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 18, fontWeight: "800", color: color.ink },
  label: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: color.muted,
    marginBottom: 6,
  },
  row: { gap: 6, paddingBottom: 4 },
  rowGap: { paddingBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    height: 44,
    borderRadius: 14,
    backgroundColor: color.chip,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  // Six to a row: (100% - 5 gaps) / 6.
  gridChip: { flexBasis: "15%", flexGrow: 1, minWidth: 48 },
  chipHot: {
    backgroundColor: color.pink,
    minWidth: 54,
    paddingHorizontal: 12,
    shadowColor: color.pinkDeep,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  chipText: { fontSize: 15, fontWeight: "800", color: color.ink },
  chipTextHot: { color: "#fff" },
  mini: {
    height: 44,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: color.mini,
    alignItems: "center",
    justifyContent: "center",
  },
  miniOn: { backgroundColor: color.ink },
  miniText: { fontSize: 14, fontWeight: "700", color: color.ink },
  miniTextOn: { color: "#fff" },
  place: {
    height: 50,
    borderRadius: 16,
    backgroundColor: color.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  placeOff: { backgroundColor: color.disabled },
  placeText: { fontSize: 17, fontWeight: "800", color: "#fff" },
  placeTextOff: { color: color.muted },
});
