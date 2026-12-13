import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SparkIcon } from '../ui/icons';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { color } from '../ui/theme';
import { ASK_CHIPS, ASK_COPY, boxFill, changedWhileWorking, chipFill, droppedLine, initialKeeps, keptCount, rowView, unreadableLine, withKeeps } from './askModel';
import type { AskOutcome, AskReview } from './askFlow';
import type { ProposalRow } from '@verses-and-vinyl/domain';

/** What the box holds when the sheet opens. A new `id` each time, so the same text fills the box again. */
export interface AskPrefill {
  id: number;
  text: string;
}

interface Props {
  open: boolean;
  prefill: AskPrefill;
  onClose: () => void;
  /** Runs the ask. The signal aborts it (Stop). */
  onAsk: (ask: string, signal: AbortSignal, onText: (textSoFar: string) => void) => Promise<AskOutcome>;
  /** Applies the kept rows. null when something was applied (the sheet then closes), else the line to show. */
  onApply: (review: AskReview, rows: ProposalRow[]) => Promise<string | null>;
}

type Phase = { kind: 'prompt' } | { kind: 'working' } | { kind: 'review'; review: AskReview };

/**
 * The Ask sheet (epic #137, #148). A box with chips that pre-fill it; then Thinking… with Stop; then the review:
 * the helper's words and one row for each proposed change, each kept or skipped. It writes nothing itself: the
 * app applies the kept rows (`onApply`).
 */
export function AskSheet({ open, prefill, onClose, onAsk, onApply }: Props) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>({ kind: 'prompt' });
  const [error, setError] = useState<string | null>(null);
  const [keeps, setKeeps] = useState<Record<string, boolean>>({});
  const [applying, setApplying] = useState(false);
  /** The helper's words as they arrive, while it works. */
  const [live, setLive] = useState('');
  // Set at once, before any await, so a quick second tap finds them. `abort` is also the "an ask is running" flag.
  const abort = useRef<AbortController | null>(null);
  const applyBusy = useRef(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // Focus the box once its text is in, so the cursor lands where `selection` says. The spot is a one-time
  // instruction: let go of it afterwards, so typing moves the cursor as usual.
  const letGo = () => {
    setTimeout(() => input.current?.focus(), 0);
    setTimeout(() => setSelection(undefined), 150);
  };
  const fill = (to: { text: string; cursor: number }) => {
    setText(to.text);
    setSelection({ start: to.cursor, end: to.cursor });
    letGo();
  };

  // Each opening starts a new ask, with the box pre-filled when an entry point asked for it. Set while rendering,
  // as the Sheet does: the sheet shows the new state at once, not one frame late.
  const opening = open ? prefill.id : -1;
  const [seen, setSeen] = useState(-1);
  if (opening !== seen) {
    setSeen(opening);
    if (open) {
      const to = boxFill(prefill.text);
      setPhase({ kind: 'prompt' });
      setError(null);
      setApplying(false);
      setText(to.text);
      setSelection(prefill.text ? { start: to.cursor, end: to.cursor } : undefined);
    }
  }
  useEffect(() => {
    if (open && prefill.text) letGo();
    // `letGo` only focuses the box and later lets go of the cursor spot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefill.id]);
  useEffect(() => () => abort.current?.abort(), []);
  // A new opening never waits for an ask of the one before: that one is stopped, and its answer is ignored.
  useEffect(() => {
    if (!open) return;
    abort.current?.abort();
    abort.current = null;
    applyBusy.current = false;
  }, [open, prefill.id]);

  const ask = async () => {
    const asked = text.trim();
    if (!asked || phase.kind !== 'prompt' || abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    setPhase({ kind: 'working' });
    setLive('');
    const outcome = await onAsk(asked, controller.signal, (t) => {
      if (abort.current === controller) setLive(t);
    });
    // The sheet was closed or opened again meanwhile: this answer belongs to an old ask.
    if (abort.current !== controller) return;
    abort.current = null;
    if (controller.signal.aborted || outcome.kind === 'stopped') return setPhase({ kind: 'prompt' });
    if (outcome.kind === 'error') {
      setError(outcome.message);
      return setPhase({ kind: 'prompt' });
    }
    setKeeps(initialKeeps(outcome.review.rows));
    setPhase({ kind: 'review', review: outcome.review });
  };
  // Stop ends the ask at once, whatever the provider does with the abort: the box comes back and the words that
  // arrived go. The ask's own ending then finds it is no longer the current one and does nothing.
  const stop = () => {
    if (!abort.current) return;
    abort.current.abort();
    abort.current = null;
    setLive('');
    setPhase({ kind: 'prompt' });
  };
  const close = () => {
    stop();
    onClose();
  };

  const apply = async () => {
    if (phase.kind !== 'review' || applyBusy.current) return;
    applyBusy.current = true;
    setApplying(true);
    try {
      const failure = await onApply(phase.review, withKeeps(phase.review.rows, keeps));
      if (failure === null) onClose();
      else setError(failure);
    } finally {
      applyBusy.current = false;
      setApplying(false);
    }
  };

  const review = phase.kind === 'review' ? phase.review : null;
  const kept = review ? keptCount(review.rows, keeps) : 0;
  const stale = useMemo(() => (review ? changedWhileWorking(review.base, review.current, withKeeps(review.rows, keeps)) : false), [review, keeps]);
  const dropped = review ? droppedLine(review.dropped) : null;
  const unreadable = review ? unreadableLine(review.unreadable) : null;
  const blank = !text.trim();

  return (
    <Sheet inline avoidKeyboard visible={open} onClose={close} maxHeight={0.85} closeLabel="Close ask" style={styles.sheet}>
      <View testID="ask-sheet" style={[styles.inner, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <SparkIcon color={color.pink} size={22} />
          <Text style={styles.title} accessibilityRole="header">
            {ASK_COPY.title}
          </Text>
          <Pressable style={({ pressed }) => [styles.close, pressed && styles.pressed]} onPress={close} accessibilityRole="button" accessibilityLabel="Close" testID="ask-close" hitSlop={8}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        {review ? (
          <>
            <SheetScrollView style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="ask-review">
              <View style={styles.bubble}>
                <Text style={styles.bubbleText} testID="ask-text">
                  {review.text || 'Done.'}
                </Text>
              </View>
              {stale ? (
                <Text style={styles.stale} testID="ask-stale" accessibilityRole="alert">
                  {ASK_COPY.stale}
                </Text>
              ) : null}
              {review.rows.map((row) => {
                const view = rowView(row);
                const on = keeps[row.id] ?? row.keep;
                return (
                  <View key={row.id} style={[styles.row, !on && styles.rowOff]} testID="ask-row">
                    <View style={styles.rowText}>
                      <Text style={[styles.summary, !on && styles.summaryOff]}>{view.summary}</Text>
                      {view.mark ? (
                        <Text style={styles.mark} testID="ask-mark">
                          {view.mark}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      style={[styles.toggle, on ? styles.toggleOn : styles.toggleOff]}
                      onPress={() => setKeeps((k) => ({ ...k, [row.id]: !on }))}
                      testID="ask-keep"
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Keep: ${view.summary}`}
                      accessibilityState={{ checked: on }}
                      aria-checked={on}
                    >
                      <Text style={[styles.toggleText, on && styles.toggleTextOn]}>{on ? ASK_COPY.keep : ASK_COPY.skip}</Text>
                    </Pressable>
                  </View>
                );
              })}
              {dropped ? (
                <Text style={styles.quiet} testID="ask-dropped">
                  {dropped}
                </Text>
              ) : null}
              {unreadable ? (
                <Text style={styles.quiet} testID="ask-unreadable">
                  {unreadable}
                </Text>
              ) : null}
              {error ? (
                <Text style={styles.error} testID="ask-error" accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
            </SheetScrollView>
            <View style={styles.buttons}>
              {review.rows.length === 0 ? (
                <Pressable style={({ pressed }) => [styles.primary, styles.grow, pressed && styles.dim]} onPress={close} accessibilityRole="button" testID="ask-done">
                  <Text style={styles.primaryText}>{ASK_COPY.done}</Text>
                </Pressable>
              ) : (
                <>
                  <Pressable style={({ pressed }) => [styles.ghost, pressed && styles.pressed]} onPress={close} accessibilityRole="button" testID="ask-discard">
                    <Text style={styles.ghostText}>{ASK_COPY.discard}</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.primary, styles.grow, pressed && styles.dim, (kept === 0 || applying) && styles.off]}
                    onPress={() => void apply()}
                    disabled={kept === 0 || applying}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: kept === 0 || applying }}
                    testID="ask-apply"
                  >
                    <Text style={styles.primaryText}>{kept === 0 ? ASK_COPY.apply : `${ASK_COPY.apply} ${kept} ${kept === 1 ? 'change' : 'changes'}`}</Text>
                  </Pressable>
                </>
              )}
            </View>
          </>
        ) : (
          <>
            <SheetScrollView style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="ask-prompt">
              {phase.kind === 'working' ? null : (
                <View style={styles.chips}>
                  {ASK_CHIPS.map((chip) => (
                    <Pressable key={chip.label} style={({ pressed }) => [styles.chip, pressed && styles.pressed]} onPress={() => fill(chipFill(chip))} testID="ask-chip" accessibilityRole="button">
                      <Text style={styles.chipText}>{chip.label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {phase.kind === 'working' && live ? (
                <View style={styles.bubble}>
                  <Text style={styles.bubbleText} testID="ask-live">
                    {live}
                  </Text>
                </View>
              ) : null}
              {phase.kind === 'working' ? (
                <View style={styles.working} testID="ask-working">
                  <ActivityIndicator size="small" color={color.muted} />
                  <Text style={styles.workingText}>{ASK_COPY.working}</Text>
                </View>
              ) : null}
              {error ? (
                <Text style={styles.error} testID="ask-error" accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
            </SheetScrollView>
            <View style={styles.askBlock}>
              <TextInput
                ref={input}
                testID="ask-input"
                style={styles.input}
                value={text}
                onChangeText={setText}
                selection={selection}
                placeholder={ASK_COPY.placeholder}
                placeholderTextColor={color.faint}
                accessibilityLabel="Ask the helper"
                autoComplete="off"
                multiline
                scrollEnabled
                textAlignVertical="top"
                editable={phase.kind !== 'working'}
              />
              {phase.kind === 'working' ? (
                <Pressable style={({ pressed }) => [styles.ghost, pressed && styles.pressed]} onPress={stop} accessibilityRole="button" testID="ask-stop">
                  <Text style={styles.ghostText}>{ASK_COPY.stop}</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.primary, pressed && styles.dim, blank && styles.off]}
                  onPress={() => void ask()}
                  disabled={blank}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: blank }}
                  testID="ask-send"
                >
                  <Text style={styles.primaryText}>{ASK_COPY.send}</Text>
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
  inner: { paddingTop: 8, paddingHorizontal: 16, flexShrink: 1, minHeight: 0 },
  shrink: { flexShrink: 1, minHeight: 0 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '800', color: color.ink },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: color.pressed },
  closeText: { fontSize: 18, fontWeight: '700', color: color.ink },
  body: { gap: 8, paddingVertical: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '800', color: color.ink },
  working: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  workingText: { fontSize: 14, color: color.muted },
  error: { fontSize: 14, lineHeight: 20, color: color.danger, fontWeight: '700' },
  askBlock: { gap: 8, marginTop: 8 },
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
  bubble: { alignSelf: 'flex-start', maxWidth: '92%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: color.card, borderWidth: 2, borderColor: color.border },
  bubbleText: { fontSize: 15, lineHeight: 21, color: color.ink },
  stale: { fontSize: 14, lineHeight: 20, color: color.pinkDeep, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, minHeight: 56 },
  rowOff: { backgroundColor: color.mini },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  summary: { fontSize: 15, lineHeight: 21, color: color.ink, fontWeight: '700' },
  summaryOff: { color: color.muted, textDecorationLine: 'line-through' },
  mark: { fontSize: 12, lineHeight: 16, color: color.danger, fontWeight: '800' },
  toggle: { minWidth: 64, minHeight: 40, paddingHorizontal: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  toggleOn: { backgroundColor: color.pink },
  toggleOff: { backgroundColor: color.chip, borderWidth: 2, borderColor: color.border },
  toggleText: { fontSize: 14, fontWeight: '800', color: color.muted },
  toggleTextOn: { color: color.onAccent },
  quiet: { fontSize: 13, color: color.muted },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  grow: { flex: 1 },
  off: { opacity: 0.45 },
  dim: { opacity: 0.8 },
  primary: { minHeight: 48, paddingHorizontal: 18, borderRadius: 14, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 15, fontWeight: '800', color: color.onAccent },
  ghost: { minHeight: 48, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 15, fontWeight: '800', color: color.ink },
});
