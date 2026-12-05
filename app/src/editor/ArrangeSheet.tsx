import type { SectionKind } from "@verses-and-vinyl/domain";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { Sheet, SheetScrollView } from "../ui/Sheet";
import { DownIcon, TrashIcon, UpIcon } from "../ui/icons";
import { spring } from "../ui/motion";
import { color } from "../ui/theme";
import { ARRANGE_EMPTY, ARRANGE_HINT, ARRANGE_TITLE } from "./arrange";
import type { ArrangeRow } from "./arrange";

/** A section's name tag: background and ink, by kind. */
export const KIND_COLORS: Record<SectionKind, [string, string]> = {
  verse: [color.verseBg, color.verseInk],
  chorus: [color.chorusBg, color.chorusInk],
  bridge: [color.bridgeBg, color.bridgeInk],
  intro: [color.otherBg, color.ink],
  outro: [color.otherBg, color.ink],
  custom: [color.otherBg, color.ink],
};

// Rows slide to their new places. Not on the web build (tests only): a test reading a row's place mid-slide would get the wrong one.
const SLIDE =
  Platform.OS === "web"
    ? undefined
    : LinearTransition.springify()
        .stiffness(spring.glide.stiffness)
        .damping(spring.glide.damping)
        .mass(spring.glide.mass);

interface Props {
  visible: boolean;
  rows: ArrangeRow[];
  /** The occurrence to highlight. */
  focus: string | null;
  onMove: (occurrenceId: string, delta: -1 | 1) => void;
  onDelete: (occurrenceId: string) => void;
  /** Done, the scrim, a drag down or Android back. */
  onClose: () => void;
  /** The sheet's height on screen, so the delete toast can sit above it instead of over its rows. */
  onHeight?: (height: number) => void;
}

/** The parts of the song in play order, to move or delete (prototype `arrangeHTML`). Drawn in the page, so it closes at once. */
export function ArrangeSheet({
  visible,
  rows,
  focus,
  onMove,
  onDelete,
  onClose,
  onHeight,
}: Props) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      inline
      maxHeight={0.8}
      closeLabel="Close"
      scrimTestID="arrange-scrim"
      scrimOpacity={0.45}
      style={styles.sheet}
    >
      <View style={styles.whole} testID="arrange-sheet" onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} accessibilityRole="header">
              {ARRANGE_TITLE}
            </Text>
            <Text style={styles.hint}>{ARRANGE_HINT}</Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.done, pressed && styles.pressed]}
            onPress={onClose}
            testID="arrange-done"
            accessibilityRole="button"
          >
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <SheetScrollView
          contentContainerStyle={styles.list}
          testID="arrange-list"
        >
          {rows.length === 0 ? (
            <Text style={styles.empty} testID="arrange-empty">
              {ARRANGE_EMPTY}
            </Text>
          ) : null}
          {rows.map((row) => (
            <Row
              key={row.occurrenceId}
              row={row}
              highlighted={row.occurrenceId === focus}
              onMove={onMove}
              onDelete={onDelete}
            />
          ))}
        </SheetScrollView>
      </View>
    </Sheet>
  );
}

interface RowProps {
  row: ArrangeRow;
  highlighted: boolean;
  onMove: Props["onMove"];
  onDelete: Props["onDelete"];
}

function Row({ row, highlighted, onMove, onDelete }: RowProps) {
  const [bg, ink] = KIND_COLORS[row.kind];
  const id = row.occurrenceId;
  return (
    <Animated.View
      layout={SLIDE}
      style={[styles.row, highlighted && styles.highlight]}
      testID="arrange-row"
      accessibilityState={{ selected: highlighted }}
      aria-selected={highlighted}
    >
      <Text
        style={styles.num}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {row.number}
      </Text>
      <View style={styles.text}>
        <View style={styles.tags}>
          <Text style={[styles.tag, { backgroundColor: bg, color: ink }]}>
            {row.name}
          </Text>
          {row.linked ? <Text style={styles.linkedTag}>linked</Text> : null}
        </View>
        <Text style={styles.first} numberOfLines={1}>
          {row.firstLine}
        </Text>
      </View>
      <IconButton
        testID="arrange-up"
        label={`Move ${row.name} up`}
        disabled={!row.canUp}
        onPress={() => onMove(id, -1)}
      >
        <UpIcon color={color.ink} />
      </IconButton>
      <IconButton
        testID="arrange-down"
        label={`Move ${row.name} down`}
        disabled={!row.canDown}
        onPress={() => onMove(id, 1)}
      >
        <DownIcon color={color.ink} />
      </IconButton>
      <IconButton
        testID="arrange-delete"
        label={`Delete ${row.name}`}
        onPress={() => onDelete(id)}
      >
        <TrashIcon color={color.danger} />
      </IconButton>
    </Animated.View>
  );
}

function IconButton({
  testID,
  label,
  disabled,
  onPress,
  children,
}: {
  testID: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressedButton,
        disabled && styles.disabled,
      ]}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: color.page,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: color.border,
  },
  whole: { flexShrink: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 10,
  },
  headText: { flex: 1 },
  title: { fontSize: 20, fontWeight: "800", color: color.ink },
  hint: { fontSize: 14, color: color.muted, marginTop: 3 },
  done: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: color.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { fontSize: 17, fontWeight: "800", color: "#fff" },
  pressed: { opacity: 0.8 },
  list: { gap: 6, paddingHorizontal: 18, paddingBottom: 28 },
  empty: { fontSize: 14, lineHeight: 20, color: color.muted },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 4,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: color.border,
    backgroundColor: "#fff",
  },
  highlight: { borderColor: color.linked, backgroundColor: "#FFF5F9" },
  num: {
    width: 22,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "800",
    color: color.faint,
  },
  text: { flex: 1, minWidth: 0, gap: 3, paddingLeft: 6 },
  tags: { flexDirection: "row", alignItems: "center", gap: 6 },
  tag: {
    fontSize: 13,
    fontWeight: "800",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    overflow: "hidden",
  },
  linkedTag: {
    fontSize: 10,
    fontWeight: "700",
    color: "#5E3B6E",
    backgroundColor: "#F7E4ED",
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 999,
    overflow: "hidden",
  },
  first: { fontSize: 13, color: color.muted },
  button: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  pressedButton: { backgroundColor: color.pressed },
  disabled: { opacity: 0.35 },
});
