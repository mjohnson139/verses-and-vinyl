import type { Song, songHelper } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import Animated from 'react-native-reanimated';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deviceFs, storeRoot } from '../store/deviceFs';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { color } from '../ui/theme';
import { readChat, writeChat } from './chatStorage';
import { getChatProvider } from './chatProviderFor';
import { HelperToolPanel } from './HelperToolPanel';
import { initialChat, sendChat } from './songChat';
import { HELPER_TABS } from './songTools';
import type { HelperTab } from './songTools';
import { useHelperTools } from './useHelperTools';
import type { ChordIdeasForLine } from './useHelperTools';
import type { ChatState } from './songChat';

export interface HelperReviewStart {
  /** The song the review was made from. */
  base: Song;
  review: songHelper.Review;
  summary: string;
}

export const HELPER_COPY = {
  title: 'Helper',
  placeholder: 'What should the helper do? For example: give me a bridge',
  emptyHint: 'Start from a one-line idea.',
  send: 'Send',
  cancel: 'Cancel',
  working: 'The helper is working…',
} as const;

const isEmptySong = (song: Song) => !song.title.trim() && Object.values(song.sections).every((s) => s.lines.every((l) => !l.text.trim()));

/**
 * The song chat (#63). The songwriter types a request; the helper answers with a summary and, when it changed
 * anything, a review that opens on the song. The chat keeps its last turns on the device (`chatStorage`).
 */
export function HelperSheet({ open, songId, getSong, lastLineId, onClose, onReview, onChordIdeas }: { open: boolean; songId: string; getSong: () => Song; lastLineId: string | null; onClose: () => void; onReview: (start: HelperReviewStart) => void; onChordIdeas: (ideas: ChordIdeasForLine | null) => void }) {
  const insets = useSafeAreaInsets();
  const [chat, setChat] = useState<ChatState>(() => initialChat());
  const [ask, setAsk] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The helper's summary as it arrives. Empty until the first words. */
  const [live, setLive] = useState('');
  const abort = useRef<AbortController | null>(null);
  const turnsRef = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const [tab, setTab] = useState<HelperTab>('ask');
  const tools = useHelperTools({ open, getSong, lastLineId, onChordIdeas });

  // Each opening reads the saved chat for this song, unless a request is still out.
  useEffect(() => {
    if (open && !abort.current) setChat(initialChat(readChat(deviceFs, storeRoot, songId)));
  }, [open, songId]);
  useEffect(() => () => abort.current?.abort(), []);

  const send = async () => {
    if (sending || !ask.trim()) return;
    const controller = new AbortController();
    abort.current = controller;
    const base = getSong();
    setSending(true);
    setError(null);
    setLive('');
    const next = await sendChat(chat, ask, { provider: getChatProvider(), getSong, signal: controller.signal, onSummary: (s) => !controller.signal.aborted && setLive(s) });
    abort.current = null;
    setSending(false);
    setLive('');
    // Cancelled: the answer is dropped.
    if (controller.signal.aborted) return;
    if (next.status.kind === 'error') return setError(next.status.message);
    setAsk('');
    setChat(next);
    writeChat(deviceFs, storeRoot, songId, next.turns);
    if (next.status.kind === 'review' && next.status.review) onReview({ base, review: next.status.review, summary: next.status.summary });
  };
  const cancel = () => abort.current?.abort();
  const cancelAndClose = () => {
    cancel();
    tools.cancel();
    onClose();
  };

  return (
    <Sheet inline avoidKeyboard visible={open} onClose={cancelAndClose} maxHeight={0.75} closeLabel="Close helper" style={styles.sheet}>
      <View testID="helper-sheet" style={[styles.inner, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {HELPER_COPY.title}
          </Text>
          <Pressable style={({ pressed }) => [styles.close, pressed && styles.closePressed]} onPress={cancelAndClose} accessibilityRole="button" accessibilityLabel="Close" testID="helper-close" hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <View style={styles.tabs} accessibilityRole="tablist">
          {HELPER_TABS.map((t) => (
            <Pressable key={t.key} style={[styles.tab, tab === t.key && styles.tabOn]} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} testID={`helper-tab-${t.key}`}>
              <Text style={[styles.tabText, tab === t.key && styles.tabTextOn]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        {tab !== 'ask' ? (
          <SheetScrollView style={styles.shrink} contentContainerStyle={styles.turns} keyboardShouldPersistTaps="handled" testID="helper-tool-scroll">
            <HelperToolPanel tool={tab} tools={tools} />
          </SheetScrollView>
        ) : (
          <>
        {/* The turns scroll and shrink; the Ask box below them always stays in the sheet (owner, 2026-12-10). */}
        <SheetScrollView ref={turnsRef} style={styles.shrink} contentContainerStyle={styles.turns} keyboardShouldPersistTaps="handled" onContentSizeChange={() => turnsRef.current?.scrollToEnd({ animated: false })} testID="helper-turns">
          {chat.turns.length === 0 && isEmptySong(getSong()) ? <Text style={styles.hint}>{HELPER_COPY.emptyHint}</Text> : null}
          {chat.turns.map((t, i) => (
            <View key={i} style={[styles.bubble, t.role === 'user' ? styles.mine : styles.theirs]} testID={t.role === 'user' ? 'helper-request' : 'helper-summary'}>
              <Text style={[styles.bubbleText, t.role === 'user' && styles.mineText]}>{t.text}</Text>
            </View>
          ))}
          {sending && live ? (
            <View style={[styles.bubble, styles.theirs]} testID="helper-live">
              <Text style={styles.bubbleText}>{live}</Text>
            </View>
          ) : null}
          {sending ? (
            <View style={styles.working} testID="helper-working">
              <ActivityIndicator size="small" color={color.muted} />
              <Text style={styles.workingText}>{HELPER_COPY.working}</Text>
            </View>
          ) : null}
          {error ? (
            <Text style={styles.error} testID="helper-error" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </SheetScrollView>

        {/* A big box, as in the prototype: a request is often a sentence or two (owner, 2026-12-10). */}
        <View style={styles.askBlock}>
          <TextInput
            testID="helper-ask"
            style={styles.input}
            value={ask}
            onChangeText={setAsk}
            placeholder={HELPER_COPY.placeholder}
            placeholderTextColor={color.faint}
            accessibilityLabel="Ask the helper"
            autoComplete="off"
            multiline
            scrollEnabled
            textAlignVertical="top"
            editable={!sending}
          />
          {sending ? (
            <Pressable style={({ pressed }) => [styles.ghost, pressed && styles.closePressed]} onPress={cancel} accessibilityRole="button" testID="helper-cancel">
              <Text style={styles.ghostText}>{HELPER_COPY.cancel}</Text>
            </Pressable>
          ) : (
            <Pressable style={({ pressed }) => [styles.send, pressed && styles.sendPressed, !ask.trim() && styles.sendOff]} onPress={() => void send()} disabled={!ask.trim()} accessibilityRole="button" accessibilityState={{ disabled: !ask.trim() }} testID="helper-send">
              <Text style={styles.sendText}>{HELPER_COPY.send}</Text>
            </Pressable>
          )}
        </View>
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.page, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: color.border },
  // The sheet has a max height; the inner view and the turns must shrink to it, or the Ask box falls off the bottom.
  inner: { paddingTop: 8, paddingHorizontal: 16, flexShrink: 1, minHeight: 0 },
  shrink: { flexShrink: 1, minHeight: 0 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '800', color: color.ink },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  closePressed: { backgroundColor: color.pressed },
  closeText: { fontSize: 18, fontWeight: '700', color: color.ink },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 6 },
  tab: { minHeight: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: color.ink },
  tabText: { fontSize: 14, fontWeight: '700', color: color.ink },
  tabTextOn: { color: color.onAccent },
  turns: { gap: 8, paddingVertical: 8 },
  hint: { fontSize: 16, lineHeight: 22, color: color.muted, paddingVertical: 8 },
  bubble: { maxWidth: '85%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18 },
  mine: { alignSelf: 'flex-end', backgroundColor: color.pink },
  theirs: { alignSelf: 'flex-start', backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  bubbleText: { fontSize: 15, lineHeight: 21, color: color.ink },
  mineText: { color: color.onAccent },
  working: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  workingText: { fontSize: 14, color: color.muted },
  error: { fontSize: 14, lineHeight: 20, color: color.danger, fontWeight: '700' },
  askBlock: { gap: 8, marginTop: 8 },
  // The prototype's box: at least 96 high, 16 on 1.45 lines. It grows with the text to 160, then scrolls.
  input: {
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
    minHeight: 96,
    maxHeight: 160,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: color.border,
    backgroundColor: color.card,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 16,
    lineHeight: 23,
    color: color.ink,
  },
  sendOff: { opacity: 0.45 },
  send: { minHeight: 48, paddingHorizontal: 18, borderRadius: 14, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  sendPressed: { opacity: 0.8 },
  sendText: { fontSize: 15, fontWeight: '800', color: color.onAccent },
  ghost: { minHeight: 48, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 15, fontWeight: '800', color: color.ink },
});
