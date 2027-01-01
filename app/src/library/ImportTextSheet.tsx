import type { SongTextInput } from '@verses-and-vinyl/domain';
import { SONG_TEXT_MAX, SONG_TITLE_MAX, SOUND_MAX } from '@verses-and-vinyl/domain';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { color } from '../ui/theme';
import { IMPORT_COPY, importPreview } from './importText';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Makes, saves and opens the song. False when it could not. */
  onAdd: (input: SongTextInput) => Promise<boolean>;
}

/** "Add a song from text" (#263): paste a Suno song, a ChordPro chart or lyrics; see what the app found; add it. */
export function ImportTextSheet({ open, onClose, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [sound, setSound] = useState('');
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  // The text stays after a close by mistake; only an added song clears it.
  const input = useMemo(() => ({ text, title, sound }), [text, title, sound]);
  const late = useDeferredValue(input);
  const found = useMemo(() => importPreview(late), [late]);
  const ready = !!text.trim();

  const add = async () => {
    if (!ready || busy.current) return;
    busy.current = true;
    setFailed(false);
    const ok = await onAdd(input).catch(() => false);
    busy.current = false;
    if (!ok) return setFailed(true);
    setText('');
    setTitle('');
    setSound('');
  };

  return (
    <Sheet inline avoidKeyboard visible={open} onClose={onClose} maxHeight={0.92} closeLabel="Close add a song" style={styles.sheet}>
      <View testID="import-sheet" style={[styles.inner, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {IMPORT_COPY.title}
          </Text>
          <Pressable style={({ pressed }) => [styles.close, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="import-close" hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
        <SheetScrollView style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.hint}>{IMPORT_COPY.hint}</Text>
          <Text style={styles.label}>{IMPORT_COPY.text}</Text>
          <TextInput
            testID="import-text"
            style={[styles.area, styles.tall]}
            value={text}
            onChangeText={setText}
            placeholder={IMPORT_COPY.textPlaceholder}
            placeholderTextColor={color.faint}
            accessibilityLabel={IMPORT_COPY.text}
            maxLength={SONG_TEXT_MAX}
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="off"
            multiline
            scrollEnabled
            textAlignVertical="top"
          />
          {found ? (
            <View style={styles.found} testID="import-found" accessibilityLiveRegion="polite">
              <Text style={styles.foundText}>{found.summary}</Text>
              <Text style={styles.parts} numberOfLines={3}>
                {found.parts}
              </Text>
              {found.skipped ? <Text style={styles.skipped}>{found.skipped}</Text> : null}
            </View>
          ) : null}
          <Text style={styles.label}>{IMPORT_COPY.songTitle}</Text>
          <TextField testID="import-title" value={title} onChangeText={setTitle} placeholder={IMPORT_COPY.songTitlePlaceholder} maxLength={SONG_TITLE_MAX} accessibilityLabel={IMPORT_COPY.songTitle} style={styles.field} />
          <Text style={styles.label}>{IMPORT_COPY.sound}</Text>
          <TextInput
            testID="import-sound"
            style={styles.area}
            value={sound}
            onChangeText={setSound}
            placeholder={IMPORT_COPY.soundPlaceholder}
            placeholderTextColor={color.faint}
            accessibilityLabel={IMPORT_COPY.sound}
            maxLength={SOUND_MAX}
            multiline
            scrollEnabled
            textAlignVertical="top"
          />
          {failed ? (
            <Text style={styles.error} accessibilityRole="alert">
              {IMPORT_COPY.failed}
            </Text>
          ) : null}
        </SheetScrollView>
        <Pressable style={({ pressed }) => [styles.primary, pressed && styles.dim, !ready && styles.off]} onPress={() => void add()} disabled={!ready} accessibilityRole="button" accessibilityState={{ disabled: !ready }} testID="import-add">
          <Text style={styles.primaryText}>{IMPORT_COPY.add}</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.page, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: color.border },
  inner: { paddingTop: 8, paddingHorizontal: 16, flexShrink: 1, minHeight: 0 },
  shrink: { flexShrink: 1, minHeight: 0 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '800', color: color.ink },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: color.pressed },
  closeText: { fontSize: 18, fontWeight: '700', color: color.ink },
  body: { paddingBottom: 12 },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
  label: { fontSize: 13, fontWeight: '700', color: color.muted, marginTop: 12, marginBottom: 6 },
  area: { ...noOutline, minHeight: 76, maxHeight: 120, borderRadius: 14, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, lineHeight: 21, color: color.ink },
  tall: { height: 190, maxHeight: 190 },
  field: { paddingHorizontal: 12 },
  found: { marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: color.chip, gap: 4 },
  foundText: { fontSize: 14, lineHeight: 20, fontWeight: '800', color: color.ink },
  parts: { fontSize: 13, lineHeight: 18, color: color.muted },
  skipped: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: color.danger },
  error: { marginTop: 10, fontSize: 14, lineHeight: 20, color: color.danger, fontWeight: '700' },
  primary: { minHeight: 48, marginTop: 8, borderRadius: 16, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  dim: { opacity: 0.8 },
  off: { opacity: 0.4 },
});
