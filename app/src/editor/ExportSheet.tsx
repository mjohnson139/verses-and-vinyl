import {
  LEAD_SHEET_MARGIN_MM,
  chordSheetHtml,
  displayTitle,
  leadSheetHtml,
  songWithBand,
} from "@verses-and-vinyl/domain";
import type { Band, Song } from "@verses-and-vinyl/domain";
import { useEffect, useRef, useState } from "react";
import type { TextStyle } from "react-native";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckIcon, CopyIcon } from "../ui/icons";
import { Sheet } from "../ui/Sheet";
import { Toast } from "../ui/Toast";
import { color } from "../ui/theme";
import { copyText } from "./clipboard";
import {
  COPY_FAILED,
  EMPTY_EXPORT,
  EXPORT_FORMATS,
  NOTHING_TO_COPY,
  PRINT_FAILED,
  SHARE_FAILED,
  copiedMessage,
  copyLabel,
  exportSubtitle,
  exportText,
  hasLeadSheet,
  hasWords,
  sunoBoxes,
  sunoTooLong,
} from "./exportSheet";
import type { ExportFormat } from "./exportSheet";
import { printHtml } from "./print";

const TOAST_MS = 2400;
/** How long Copy shows its tick. */
const COPIED_MS = 1600;
const MONO = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

/** The header button that opens the export sheet: a tray with an arrow leaving it. */
export function ExportButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.iconButton,
        pressed && { backgroundColor: color.pressed },
      ]}
      onPress={onPress}
      testID="export"
      accessibilityRole="button"
      accessibilityLabel="Export song"
    >
      <View style={styles.glyph}>
        <View style={styles.tray} />
        <View style={styles.arrowShaft} />
        <View style={styles.arrowHead} />
      </View>
    </Pressable>
  );
}

/** One of Suno's boxes: its name, the text, and Copy. */
function SunoBox({ box, label, text, onFail }: { box: string; label: string; text: string; onFail: () => void }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      // No clipboard on the device: the share sheet has Copy.
      if (!copyText) {
        await Share.share({ message: text });
        return;
      }
      await copyText(text);
    } catch {
      return onFail();
    }
    AccessibilityInfo.announceForAccessibility(`${label} copied`);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };
  return (
    <View style={styles.sunoBox}>
      <View style={styles.sunoHead}>
        <Text style={styles.sunoLabel}>{label}</Text>
        <Pressable
          style={({ pressed }) => [styles.copyFlat, copied && styles.copyDone, pressed && styles.copyPressed]}
          onPress={() => void copy()}
          disabled={!text}
          testID={`suno-copy-${box}`}
          accessibilityRole="button"
          accessibilityLabel={`Copy ${label.toLowerCase()}`}
          hitSlop={8}
        >
          {copied ? <CheckIcon color="#FFFFFF" size={16} /> : <CopyIcon color={color.ink} size={16} />}
          <Text style={[styles.copyText, copied && styles.copyTextDone]}>{copied ? "Copied" : "Copy"}</Text>
        </Pressable>
      </View>
      {box === "lyrics" && sunoTooLong(text) ? <Text style={styles.sunoWarn}>{sunoTooLong(text)}</Text> : null}
      <Text style={styles.sunoText} selectable testID={`suno-text-${box}`}>
        {text}
      </Text>
    </View>
  );
}

/** The Export sheet (prototype `exportHTML`, `openExport`, `copyExport`): a preview of the text, Share and Copy. */
export function ExportSheet({
  open,
  song,
  bands,
  onClose,
}: {
  open: boolean;
  song: Song;
  /** The saved bands, so the prompt and brief name the players of the song's band. */
  bands: Band[];
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("lyrics");
  // Each open starts on Lyrics, as when the sheet was mounted fresh for each open.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFormat("lyrics");
  }
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(copiedTimer.current);
    },
    [],
  );
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const text = exportText(song, format, bands);
  const words = hasWords(song);
  const sheet = open && hasLeadSheet(song);
  const flash = (message: string) => {
    clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  };
  const share = async () => {
    if (!words) return flash(NOTHING_TO_COPY);
    try {
      // Dismissing the share sheet resolves normally; it is not an error.
      await Share.share({ message: text, title: displayTitle(song) });
    } catch {
      flash(SHARE_FAILED);
    }
  };
  const copy = async () => {
    if (!words) return flash(NOTHING_TO_COPY);
    // No clipboard on the device yet: the share sheet has Copy.
    if (!copyText) return share();
    try {
      await copyText(text);
      // The button says "Copied"; a toast would sit on top of Share. Screen readers still hear what was copied.
      AccessibilityInfo.announceForAccessibility(copiedMessage(format));
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      flash(COPY_FAILED);
    }
  };

  const print = async () => {
    if (!words) return flash(NOTHING_TO_COPY);
    try {
      await printHtml(chordSheetHtml(song));
    } catch {
      flash(PRINT_FAILED);
    }
  };

  const printLeadSheet = async () => {
    try {
      await printHtml(
        leadSheetHtml(songWithBand(song, bands)),
        LEAD_SHEET_MARGIN_MM,
      );
    } catch {
      flash(PRINT_FAILED);
    }
  };

  // The shared bottom sheet (owner, 2026-12-10): a grab handle, drag down to close, and no tint behind it.
  return (
    <>
      <Sheet
        inline
        visible={open}
        onClose={onClose}
        maxHeight={0.92}
        closeLabel="Close export"
        scrimTestID="export-backdrop"
        style={styles.sheet}
      >
        <View
          style={[styles.inner, { paddingBottom: 18 + insets.bottom }]}
          testID="export-sheet"
          accessibilityLabel="Export song"
        >
          <View style={styles.grab} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title} accessibilityRole="header">
                Export
              </Text>
              <Text style={styles.subtitle}>{exportSubtitle(format)}</Text>
            </View>
            {/* The plain ✕ of History and the Song helper (owner, 2026-12-11). */}
            <Pressable
              style={({ pressed }) => [
                styles.close,
                pressed && styles.closePressed,
              ]}
              onPress={onClose}
              testID="export-close"
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          <View style={styles.segments} accessibilityRole="tablist">
            {EXPORT_FORMATS.map(({ format: f, label }) => {
              const selected = f === format;
              return (
                <Pressable
                  key={f}
                  style={[styles.segment, selected && styles.segmentOn]}
                  onPress={() => setFormat(f)}
                  testID={`export-format-${f}`}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      selected && styles.segmentTextOn,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {format === "suno" ? (
            <ScrollView
              style={{ maxHeight: Math.min(330, height * 0.42) }}
              contentContainerStyle={styles.suno}
              testID="export-suno"
            >
              {words ? (
                sunoBoxes(song, bands).map(({ box, label, text: part }) => (
                  <SunoBox key={box} box={box} label={label} text={part} onFail={() => flash(COPY_FAILED)} />
                ))
              ) : (
                <Text style={styles.subtitle}>{EMPTY_EXPORT}</Text>
              )}
            </ScrollView>
          ) : (
          <View style={styles.box}>
            <TextInput
              testID="export-text"
              style={[styles.preview, { height: Math.min(280, height * 0.36) }]}
              value={text}
              multiline
              editable={false}
              selectTextOnFocus
              placeholder={EMPTY_EXPORT}
              placeholderTextColor={color.faint}
              accessibilityLabel="Exported text"
            />
            {/* Copy sits on the text's top right corner, as on a code block, and shows a tick for a moment after a copy. */}
            <Pressable
              style={({ pressed }) => [
                styles.copy,
                copied && styles.copyDone,
                pressed && styles.copyPressed,
                !words && styles.off,
              ]}
              onPress={copy}
              disabled={!words}
              testID="export-copy"
              accessibilityRole="button"
              accessibilityLabel={copyLabel(format)}
              accessibilityState={{ disabled: !words }}
              hitSlop={8}
            >
              {copied ? (
                <CheckIcon color="#FFFFFF" size={16} />
              ) : (
                <CopyIcon color={color.ink} size={16} />
              )}
              <Text style={[styles.copyText, copied && styles.copyTextDone]}>
                {copied ? "Copied" : "Copy"}
              </Text>
            </Pressable>
          </View>
          )}
          <Pressable
            style={[styles.share, !words && styles.off]}
            onPress={share}
            disabled={!words}
            testID="export-share"
            accessibilityRole="button"
            accessibilityState={{ disabled: !words }}
          >
            <Text style={styles.shareText}>Share</Text>
          </Pressable>
          <View style={styles.printRow}>
            <Pressable
              style={[styles.print, !words && styles.off]}
              onPress={print}
              disabled={!words}
              testID="export-print"
              accessibilityRole="button"
              accessibilityState={{ disabled: !words }}
            >
              <Text style={styles.printText}>Print chord sheet</Text>
            </Pressable>
            <Pressable
              style={[styles.print, !sheet && styles.off]}
              onPress={printLeadSheet}
              disabled={!sheet}
              testID="export-lead-sheet"
              accessibilityRole="button"
              accessibilityState={{ disabled: !sheet }}
            >
              <Text style={styles.printText}>Print lead sheet</Text>
            </Pressable>
          </View>
        </View>
      </Sheet>
      {toast ? <Toast text={toast} bottom={insets.bottom + 28} /> : null}
    </>
  );
}

const noOutline = (
  Platform.OS === "web" ? { outlineStyle: "none" } : {}
) as TextStyle;
const STROKE = 2;

const styles = StyleSheet.create({
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { width: 22, height: 22 },
  tray: {
    position: "absolute",
    left: 3,
    right: 3,
    top: 9,
    bottom: 1,
    borderWidth: STROKE,
    borderTopWidth: 0,
    borderColor: color.ink,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  arrowShaft: {
    position: "absolute",
    left: 10,
    top: 2,
    width: STROKE,
    height: 13,
    backgroundColor: color.ink,
  },
  arrowHead: {
    position: "absolute",
    left: 6.5,
    top: 3,
    width: 9,
    height: 9,
    borderLeftWidth: STROKE,
    borderTopWidth: STROKE,
    borderColor: color.ink,
    transform: [{ rotate: "45deg" }],
  },
  sheet: {
    backgroundColor: color.page,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: color.border,
  },
  inner: { paddingHorizontal: 18, paddingTop: 10 },
  grab: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.grab,
    alignSelf: "center",
    marginBottom: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 12,
  },
  headerText: { flex: 1 },
  title: { fontSize: 22, fontWeight: "800", color: color.ink },
  subtitle: { fontSize: 13, color: color.muted, marginTop: 2 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  closePressed: { backgroundColor: color.pressed },
  closeText: { fontSize: 18, fontWeight: "700", color: color.ink },
  segments: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: color.segTrack,
    marginBottom: 12,
  },
  // Each tab is as wide as its word, and they share what is left: five fit on a 320 pt phone.
  segment: {
    flexGrow: 1,
    paddingHorizontal: 4,
    minHeight: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentOn: { backgroundColor: color.card },
  segmentText: { fontSize: 13, fontWeight: "700", color: color.segInk },
  segmentTextOn: { color: color.ink },
  preview: {
    ...noOutline,
    padding: 12,
    // Room for the Copy button on the top right corner, so it never covers the first line.
    paddingTop: 50,
    fontFamily: MONO,
    fontSize: 13,
    lineHeight: 19,
    color: color.ink,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 14,
    textAlignVertical: "top",
  },
  box: { position: "relative" },
  share: {
    minHeight: 48,
    marginTop: 14,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.pink,
  },
  shareText: { fontSize: 16, fontWeight: "800", color: "#FFFFFF" },
  copy: {
    position: "absolute",
    top: 8,
    right: 8,
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: color.chip,
    borderWidth: 1.5,
    borderColor: color.border,
  },
  copyFlat: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: color.chip,
    borderWidth: 1.5,
    borderColor: color.border,
  },
  suno: { gap: 10 },
  sunoBox: { padding: 12, borderRadius: 14, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, gap: 6 },
  sunoHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sunoLabel: { fontSize: 14, fontWeight: "800", color: color.ink },
  sunoWarn: { fontSize: 13, lineHeight: 18, fontWeight: "700", color: color.danger },
  sunoText: { fontFamily: MONO, fontSize: 13, lineHeight: 19, color: color.ink },
  copyPressed: { backgroundColor: color.pressed },
  copyDone: { backgroundColor: color.pink, borderColor: color.pink },
  copyText: { fontSize: 13, fontWeight: "800", color: color.ink },
  copyTextDone: { color: "#FFFFFF" },
  printRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  print: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 4,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
  },
  printText: {
    fontSize: 14,
    fontWeight: "800",
    color: color.ink,
    textAlign: "center",
  },
  off: { opacity: 0.4 },
});
