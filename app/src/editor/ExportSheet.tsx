import { displayTitle } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Toast } from '../ui/Toast';
import { COLUMN, color } from '../ui/theme';
import { copyText } from './clipboard';
import { COPY_FAILED, EMPTY_EXPORT, EXPORT_FORMATS, NOTHING_TO_COPY, SHARE_FAILED, copiedMessage, copyLabel, exportParts, exportSubtitle, exportText, hasWords, partCopied, shareLabel } from './exportSheet';
import type { ExportFormat, ExportPart } from './exportSheet';

const TOAST_MS = 2400;
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/** The header button that opens the export sheet: a tray with an arrow leaving it. */
export function ExportButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: color.pressed }]}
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

/** The Export sheet (prototype `exportHTML`, `openExport`, `copyExport`): each part with its own Copy, then Share and Copy for the whole text. */
export function ExportSheet({ song, onClose }: { song: Song; onClose: () => void }) {
  const [format, setFormat] = useState<ExportFormat>('lyrics');
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const text = exportText(song, format);
  const words = hasWords(song);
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
  const parts = exportParts(song, format);
  /** One part: copied where there is a clipboard (web), else shared (the share sheet has Copy). */
  const copyPart = async (part: ExportPart) => {
    try {
      if (copyText) {
        await copyText(part.text);
        flash(partCopied(part));
      } else {
        await Share.share({ message: part.text });
      }
    } catch {
      flash(copyText ? COPY_FAILED : SHARE_FAILED);
    }
  };
  const copy = async () => {
    if (!words) return flash(NOTHING_TO_COPY);
    if (!copyText) return;
    try {
      await copyText(text);
      flash(copiedMessage(format));
    } catch {
      flash(COPY_FAILED);
    }
  };

  return (
    <Modal visible transparent animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close export" />
        <View style={[styles.sheet, { paddingBottom: 18 + insets.bottom }]} testID="export-sheet" accessibilityLabel="Export song" accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title} accessibilityRole="header">
                Export
              </Text>
              <Text style={styles.subtitle}>{exportSubtitle(format)}</Text>
            </View>
            <Pressable style={styles.close} onPress={onClose} testID="export-close" accessibilityRole="button" accessibilityLabel="Close">
              <Text style={styles.closeText}>×</Text>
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
                  <Text style={[styles.segmentText, selected && styles.segmentTextOn]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          {/* The export a part at a time, each with its own Copy (owner, 2026-12-06). Long-press a part's text to copy some of it. */}
          <ScrollView style={{ maxHeight: height * 0.46 }} contentContainerStyle={styles.parts} testID="export-parts">
            {parts.length === 0 ? (
              <Text style={styles.empty} testID="export-empty">
                {EMPTY_EXPORT}
              </Text>
            ) : (
              parts.map((part, i) => (
                <View key={`${format}-${i}`} style={styles.part} testID="export-part">
                  <View style={styles.partHead}>
                    <Text style={styles.partLabel} numberOfLines={1}>
                      {part.label}
                    </Text>
                    <Pressable
                      style={({ pressed }) => [styles.partCopy, pressed && styles.partCopyPressed]}
                      onPress={() => void copyPart(part)}
                      testID="export-part-copy"
                      accessibilityRole="button"
                      accessibilityLabel={`${copyText ? 'Copy' : 'Share'} ${part.label}`}
                      hitSlop={6}
                    >
                      <Text style={styles.partCopyText}>{copyText ? 'Copy' : 'Share'}</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.partText} selectable testID="export-part-text">
                    {part.text}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
          <View style={styles.actions}>
            <Pressable style={[styles.action, styles.share, !words && styles.off]} onPress={share} disabled={!words} testID="export-share" accessibilityRole="button" accessibilityState={{ disabled: !words }}>
              <Text style={styles.shareText}>{copyText ? 'Share' : shareLabel(format)}</Text>
            </Pressable>
            {copyText ? (
              <Pressable style={[styles.action, styles.copy, !words && styles.off]} onPress={copy} disabled={!words} testID="export-copy" accessibilityRole="button" accessibilityState={{ disabled: !words }}>
                <Text style={styles.copyText}>{copyLabel(format)}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {toast ? <Toast text={toast} bottom={insets.bottom + 28} /> : null}
      </View>
    </Modal>
  );
}

const STROKE = 2;

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  glyph: { width: 22, height: 22 },
  tray: { position: 'absolute', left: 3, right: 3, top: 9, bottom: 1, borderWidth: STROKE, borderTopWidth: 0, borderColor: color.ink, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  arrowShaft: { position: 'absolute', left: 10, top: 2, width: STROKE, height: 13, backgroundColor: color.ink },
  arrowHead: { position: 'absolute', left: 6.5, top: 3, width: 9, height: 9, borderLeftWidth: STROKE, borderTopWidth: STROKE, borderColor: color.ink, transform: [{ rotate: '45deg' }] },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(42, 20, 56, 0.45)' },
  sheet: {
    width: '100%',
    maxWidth: COLUMN,
    alignSelf: 'center',
    backgroundColor: color.page,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: color.border,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  headerText: { flex: 1 },
  title: { fontSize: 22, fontWeight: '800', color: color.ink },
  subtitle: { fontSize: 13, color: color.muted, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  closeText: { fontSize: 24, lineHeight: 28, fontWeight: '700', color: color.ink },
  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: color.segTrack, marginBottom: 12 },
  segment: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: color.card },
  segmentText: { fontSize: 13, fontWeight: '700', color: color.segInk },
  segmentTextOn: { color: color.ink },
  parts: { gap: 8, paddingBottom: 2 },
  empty: { fontSize: 14, color: color.faint, paddingVertical: 24, textAlign: 'center' },
  part: { padding: 12, backgroundColor: color.card, borderWidth: 2, borderColor: color.border, borderRadius: 14, gap: 6 },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partLabel: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: color.muted, textTransform: 'uppercase' },
  partCopy: { minHeight: 36, minWidth: 64, paddingHorizontal: 12, borderRadius: 12, backgroundColor: color.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  partCopyPressed: { backgroundColor: color.undo },
  partCopyText: { fontSize: 14, fontWeight: '800', color: color.pinkDeep },
  partText: { fontFamily: MONO, fontSize: 13, lineHeight: 19, color: color.ink },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  action: { flex: 1, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  share: { backgroundColor: color.pink },
  shareText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  copy: { backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  copyText: { fontSize: 16, fontWeight: '800', color: color.ink },
  off: { opacity: 0.4 },
});
