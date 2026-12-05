import * as Clipboard from 'expo-clipboard';
import { chordSheetHtml, displayTitle } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import type { TextStyle } from 'react-native';
import { Modal, Platform, Pressable, Share, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Toast } from '../ui/Toast';
import { COLUMN, color } from '../ui/theme';
import { COPY_FAILED, EMPTY_EXPORT, EXPORT_FORMATS, NOTHING_TO_COPY, PRINT_FAILED, SHARE_FAILED, copiedMessage, copyLabel, exportSubtitle, exportText, hasWords } from './exportSheet';
import type { ExportFormat } from './exportSheet';
import { printHtml } from './print';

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

/** The Export sheet (prototype `exportHTML`, `openExport`, `copyExport`): a preview of the text, Share and Copy. */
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
  const copy = async () => {
    if (!words) return flash(NOTHING_TO_COPY);
    try {
      await Clipboard.setStringAsync(text);
      flash(copiedMessage(format));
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
          <View style={styles.actions}>
            <Pressable style={[styles.action, styles.share, !words && styles.off]} onPress={share} disabled={!words} testID="export-share" accessibilityRole="button" accessibilityState={{ disabled: !words }}>
              <Text style={styles.shareText}>Share</Text>
            </Pressable>
            <Pressable style={[styles.action, styles.copy, !words && styles.off]} onPress={copy} disabled={!words} testID="export-copy" accessibilityRole="button" accessibilityState={{ disabled: !words }}>
              <Text style={styles.copyText}>{copyLabel(format)}</Text>
            </Pressable>
          </View>
          <Pressable style={[styles.action, styles.print, !words && styles.off]} onPress={print} disabled={!words} testID="export-print" accessibilityRole="button" accessibilityState={{ disabled: !words }}>
            <Text style={styles.copyText}>Print chord sheet</Text>
          </Pressable>
        </View>
        {toast ? <Toast text={toast} bottom={insets.bottom + 28} /> : null}
      </View>
    </Modal>
  );
}

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;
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
  segmentText: { fontSize: 14, fontWeight: '700', color: color.segInk },
  segmentTextOn: { color: color.ink },
  preview: {
    ...noOutline,
    padding: 12,
    fontFamily: MONO,
    fontSize: 13,
    lineHeight: 19,
    color: color.ink,
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 14,
    textAlignVertical: 'top',
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  action: { flex: 1, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  share: { backgroundColor: color.pink },
  shareText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  copy: { backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  copyText: { fontSize: 16, fontWeight: '800', color: color.ink },
  print: { flex: 0, alignSelf: 'stretch', marginTop: 10, backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  off: { opacity: 0.4 },
});
