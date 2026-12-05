import { buildReview, checkpoint, makeVersion, touch } from '@verses-and-vinyl/domain';
import type { Review, SectionKind, Song, Version } from '@verses-and-vinyl/domain';
import type { ElementRef } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TextStyle } from 'react-native';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChordEditSheet } from '../editor/ChordEditSheet';
import { ChordLine } from '../editor/ChordLine';
import type { ChordMode } from '../editor/ChordLine';
import { ChordPicker } from '../editor/ChordPicker';
import { CompareView } from '../editor/CompareView';
import { HistoryButton } from '../editor/HistoryButton';
import { HistorySheet } from '../editor/HistorySheet';
import { TOAST, compareSummary, restorePlan, shouldCheckpoint } from '../editor/historySheet';
import type { VersionsPort } from '../editor/historySheet';
import { HistoryButtons } from '../editor/HistoryButtons';
import { canRedo, canUndo, record, redo, startHistory, stepKey, undo } from '../editor/history';
import type { History } from '../editor/history';
import { ModeSwitch } from '../editor/ModeSwitch';
import { SongDetails } from '../editor/SongDetails';
import { LineField } from '../editor/LineField';
import type { LineFieldHandle } from '../editor/LineField';
import { backspace, enter, typeText, withEditableLines } from '../editor/lineEdit';
import type { LineEdit } from '../editor/lineEdit';
import { canNudge, findSelected, letterContext, nudgeSelected, placeFromPicker, removeSelected, scrollForTap, tapLetter, undoRemoval, usedChords } from '../editor/chordMode';
import type { PickerState, RemovedChord, SelectedChord } from '../editor/chordMode';
import type { SaveStatus } from '../library/autosave';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinkedBadge } from '../editor/LinkedBadge';
import { LinkedInfo } from '../editor/LinkedInfo';
import { SectionBar } from '../editor/SectionBar';
import { NO_SECTIONS, chorusButtonLabel, fromBar, linkedInfo, noSectionsHint, playCounts, uniqueAt } from '../editor/sections';
import type { BarAction } from '../editor/sections';
import { Toast } from '../ui/Toast';
import { Fold } from '../ui/Fold';
import { useKeyboardShown } from '../ui/useKeyboardShown';
import { COLUMN, color } from '../ui/theme';

interface Props {
  initial: Song;
  status: SaveStatus;
  /** Every committed change, already stamped with `touch`. */
  onChange: (song: Song) => void;
  onBack: (song: Song) => void;
  /** The song's saved versions. */
  versions: VersionsPort;
}

const now = () => Date.now();

/** Prototype `flash`: a message lingers 2.4 s, with an Undo 4.5 s. */
const TOAST_MS = 2400;
const TOAST_UNDO_MS = 4500;
/** Where the toast sits so it clears the edit sheet, or the hint bar. */
const TOAST_ABOVE_SHEET = 168;
const TOAST_ABOVE_HINT = 84;
/** The section bar's height, and the gap between it and the toast above it. */
const BAR_HEIGHT = 60;
const TOAST_GAP = 10;

interface ChordToast {
  text: string;
  removed?: RemovedChord;
}

const SAVE_TEXT: Record<SaveStatus, string> = {
  saving: 'Saving…',
  saved: 'Saved on this device',
  error: "Couldn't save. Will retry",
};

const TAG: Record<SectionKind, [string, string]> = {
  verse: [color.verseBg, color.verseInk],
  chorus: [color.chorusBg, color.chorusInk],
  bridge: [color.bridgeBg, color.bridgeInk],
  intro: [color.otherBg, color.ink],
  outro: [color.otherBg, color.ink],
  custom: [color.otherBg, color.ink],
};

/**
 * The song editor: the title, then each section in play order with one
 * wrapping text field per lyric line. Enter, Backspace and paste are decided
 * by `editor/lineEdit`; this screen applies the result and moves focus.
 */
export function EditorScreen({ initial, status, onChange, onBack, versions }: Props) {
  // Undo and Redo (editor/history): the stack lives while this song is open, as in the prototype.
  const [history, setHistory] = useState(() => startHistory(withEditableLines(initial)));
  const song = history.present;
  // The latest history and song, so two quick keys never edit a stale copy.
  const latestHistory = useRef(history);
  const latest = useRef(song);
  const show = (next: History<Song>) => {
    latestHistory.current = next;
    latest.current = next.present;
    setHistory(next);
    onChange(next.present);
  };
  /**
   * Every edit goes through here, and the song only changes if the rule
   * changed it. Edits with the same `key` in a row are one Undo step (a run
   * of typing in a line, of tempo keys, of nudges of one chord). True if
   * the song changed.
   */
  const commit = (next: Song, key: string | null = null): boolean => {
    if (next === latest.current) return false;
    show(record(latestHistory.current, touch(next, now()), key));
    return true;
  };
  // Saved versions: "Your edits" is kept when the song opens, before a restore and on leaving (fire and forget).
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saved, setSaved] = useState<Version[]>([]);
  const [compare, setCompare] = useState<{ version: Version; review: Review; summary: string } | null>(null);
  const refreshVersions = async () => setSaved(await versions.list());
  const keepEdits = async (of: Song, at: number) => {
    if (!shouldCheckpoint(of)) return;
    const point = checkpoint(await versions.list(), of, at);
    if (point) await versions.save(point);
  };
  // The song as stored, not with the editable empty lines the editor adds, so reopening adds no copy.
  useEffect(() => {
    void keepEdits(initial, now()).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leave = () => {
    // Only when something changed while the song was open; otherwise the open checkpoint covers it.
    if (latest.current.updatedAt !== initial.updatedAt) void keepEdits(latest.current, now()).catch(() => undefined);
    onBack(latest.current);
  };
  const [mode, setMode] = useState<ChordMode>('lyrics');
  // The occurrence whose "Linked ×N" banner is open (prototype `S.info`).
  const [info, setInfo] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const keyboardShown = useKeyboardShown();
  // While the keyboard is up for a lyric line, or the chord picker is open, the
  // header folds to its top row so the song has room (owner, 2026-12-04). Not
  // for the title or the tempo field: the keyboard going down ends it.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTyping(false));
    return () => sub.remove();
  }, []);
  const [picker, setPicker] = useState<PickerState | null>(null);
  const folded = (typing && keyboardShown) || (mode === 'chords' && picker !== null);
  const [selected, setSelected] = useState<SelectedChord | null>(null);
  const [toast, setToast] = useState<ChordToast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const flash = (next: ChordToast) => {
    clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), next.removed ? TOAST_UNDO_MS : TOAST_MS);
  };
  const hideToast = () => {
    clearTimeout(toastTimer.current);
    setToast(null);
  };
  // A section added from the bar scrolls into view once it has laid out.
  const scrollToEnd = useRef(false);
  const changeMode = (next: ChordMode) => {
    if (next === mode) return;
    Keyboard.dismiss();
    setPicker(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    scrollToEnd.current = false;
    setMode(next);
  };
  // Undo and Redo (prototype `undo`, `redo`, `setSong`): a step back is a change too, stamped and saved like
  // any other. It closes the picker and the edit sheet, and the toast, whose Undo would now say the wrong thing.
  const step = (move: typeof undo) => {
    const next = move(latestHistory.current, (s) => touch(s, now()));
    if (next === latestHistory.current) return;
    setPicker(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    scrollToEnd.current = false;
    show(next);
  };
  // Where the song is scrolled, and where its top is on screen, so a tap can bring its letter up clear of the sheets.
  const doc = useRef<ElementRef<typeof ScrollView>>(null);
  const docTop = useRef(0);
  const docScroll = useRef(0);
  const tapOffset = (sectionId: string, lineId: string, offset: number, pageY?: number) => {
    const focus = tapLetter(latest.current, { sectionId, lineId }, offset);
    setPicker('picker' in focus ? focus.picker : null);
    setSelected('selected' in focus ? focus.selected : null);
    if (pageY !== undefined) doc.current?.scrollTo({ y: scrollForTap(docScroll.current, pageY, docTop.current), animated: true });
  };
  const place = (symbol: string) => {
    const placed = picker && placeFromPicker(latest.current, picker, symbol);
    if (placed) commit(placed.song);
    setPicker(null);
  };
  const nudge = (dir: -1 | 1) => {
    const result = selected && nudgeSelected(latest.current, selected, dir);
    if (!result) return;
    if ('song' in result) commit(result.song, stepKey.nudge(selected.chordId));
    else flash({ text: result.message });
  };
  const swap = () => {
    const found = selected && findSelected(latest.current, selected);
    if (!selected || !found) return;
    setPicker({ sectionId: selected.sectionId, lineId: selected.lineId, offset: found.chord.offset, replace: selected.chordId });
    setSelected(null);
  };
  const remove = () => {
    const result = selected && removeSelected(latest.current, selected);
    if (!result) return;
    commit(result.song);
    setSelected(null);
    flash({ text: 'Chord removed. Undo brings it back.', removed: result.removed });
  };
  const undoRemove = () => {
    const result = toast?.removed ? undoRemoval(latest.current, toast.removed) : null;
    if (result && 'message' in result) return flash({ text: result.message });
    if (result) commit(result.song);
    hideToast();
  };
  const addFromBar = (action: BarAction) => {
    const r = fromBar(latest.current, action);
    commit(r.song);
    if (r.focus) pending.current = { key: `${r.focus.occurrenceId}:${r.focus.lineId}`, at: 0 };
    if (r.message) flash({ text: r.message });
    scrollToEnd.current = true;
  };
  const makeUniqueAt = (occId: string) => {
    const r = uniqueAt(latest.current, occId);
    if (!r) return;
    commit(r.song);
    // The picker and the edit sheet point at the old section, which other copies still play.
    setPicker(null);
    setSelected(null);
    setInfo(null);
    flash({ text: r.message });
  };
  const handles = useRef(new Map<string, LineFieldHandle>());
  const pending = useRef<{ key: string; at: number } | null>(null);
  const apply = ({ song: next, caret, key }: LineEdit, occId: string) => {
    if (commit(next, key) && caret) pending.current = { key: `${occId}:${caret.lineId}`, at: caret.at };
  };
  // Focus stays in the occurrence the key was pressed in.
  useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    // Cleared either way: a caret for a line that didn't mount must not steal focus later.
    pending.current = null;
    handles.current.get(p.key)?.focusAt(p.at);
  });
  const focusFirstLine = () => {
    const occ = song.arrangement[0];
    const first = occ && song.sections[occ.sectionId]?.lines[0];
    if (occ && first) handles.current.get(`${occ.id}:${first.id}`)?.focusAt(0);
  };
  const openHistory = () => {
    Keyboard.dismiss();
    setPicker(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    setHistoryOpen(true);
    void refreshVersions().catch(() => undefined);
  };
  const saveVersion = async (name: string) => {
    try {
      await versions.save(makeVersion(latest.current, name, 'you', now()));
      await refreshVersions();
      flash({ text: TOAST.saved });
    } catch {
      flash({ text: "Couldn't save that version" });
    }
  };
  const openCompare = (version: Version) => {
    const review = buildReview(latest.current, version.snapshot);
    if (!review.changes.length) return flash({ text: TOAST.matches });
    setHistoryOpen(false);
    setCompare({ version, review, summary: compareSummary(version, now()) });
  };
  // One restore at a time: a second tap would replay a review built from the song before the first.
  const restoring = useRef(false);
  const restore = async (kept: (index: number) => boolean) => {
    if (!compare || restoring.current) return;
    restoring.current = true;
    try {
      const plan = restorePlan(await versions.list(), latest.current, compare.review, kept, compare.version, now());
      if ('song' in plan) {
        // "Your edits" must be safe before the song changes; if it can't be saved, nothing changes.
        if (plan.before) await versions.save(plan.before);
        commit(plan.song);
        setCompare(null);
        // The restore itself is done; a missing "Restored from" note loses no words.
        await versions.save(plan.after).catch(() => undefined);
      }
      setCompare(null);
      flash({ text: plan.message });
    } catch {
      flash({ text: "Couldn't restore that version" });
    } finally {
      restoring.current = false;
    }
  };
  const selectedView = selected ? findSelected(song, selected) : null;
  const nudgeable = selectedView ? canNudge(selectedView.line, selectedView.chord) : { left: false, right: false };
  const pickerLine = picker ? song.sections[picker.sectionId]?.lines.find((l) => l.id === picker.lineId) : undefined;
  const counts = playCounts(song);
  const barPadBottom = keyboardShown ? 8 : 14 + insets.bottom;
  const isNew = !initial.title && Object.values(initial.sections).every((s) => s.lines.every((l) => !l.text));

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="editor">
      <View style={styles.hdr}>
        <View style={[styles.column, styles.padded, styles.row]}>
          {/* The arrow and "My Songs" are one button. */}
          <Pressable
            style={({ pressed }) => [styles.backRow, pressed && styles.pressed]}
            onPress={leave}
            testID="back"
            accessibilityRole="button"
            accessibilityLabel="Back to My Songs"
          >
            <View style={styles.back}>
              <Text style={styles.backText}>‹</Text>
            </View>
            <Text style={styles.crumb}>My Songs</Text>
          </Pressable>
          <View style={styles.grow} />
          <HistoryButton onPress={openHistory} />
          <HistoryButtons canUndo={canUndo(history)} canRedo={canRedo(history)} onUndo={() => step(undo)} onRedo={() => step(redo)} />
        </View>
        {/* Folded, not unmounted: the title would autofocus again on a new song. */}
        <Fold folded={folded}>
          <View style={[styles.column, styles.padded, styles.more]}>
            <TextInput
              testID="song-title"
              style={styles.title}
              value={song.title}
              onChangeText={(title) => commit({ ...latest.current, title }, stepKey.title)}
              placeholder="Name your song"
              placeholderTextColor={color.faint}
              accessibilityLabel="Song title"
              autoComplete="off"
              autoFocus={isNew}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={focusFirstLine}
              onFocus={() => setTyping(false)}
            />
            <SongDetails song={song} onChange={(edit, key) => commit(edit(latest.current), key)} />
            <Text style={styles.save}>✦ {SAVE_TEXT[status]}</Text>
            <ModeSwitch mode={mode} onChange={changeMode} />
          </View>
        </Fold>
      </View>
      <ScrollView
        ref={doc}
        style={styles.doc}
        contentContainerStyle={[styles.column, styles.docInner, mode === 'chords' && styles.docChords]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => (docScroll.current = e.nativeEvent.contentOffset.y)}
        onContentSizeChange={() => {
          if (!scrollToEnd.current) return;
          scrollToEnd.current = false;
          doc.current?.scrollToEnd({ animated: true });
        }}
        onLayout={() => doc.current?.measure?.((_x, _y, _w, _h, _px, py) => (docTop.current = py))}
      >
        {song.arrangement.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{NO_SECTIONS}</Text>
            <Text style={styles.emptyText} testID="no-sections">
              {noSectionsHint(mode)}
            </Text>
          </View>
        ) : null}
        {song.arrangement.map((occ) => {
          const section = song.sections[occ.sectionId];
          if (!section) return null;
          const [bg, ink] = TAG[section.kind];
          const count = counts[section.id] ?? 1;
          return (
            <View key={occ.id} style={styles.sec}>
              <View style={styles.sechd}>
                <Text style={[styles.stag, { backgroundColor: bg, color: ink }]} testID="section-name">
                  {section.name}
                </Text>
                {count > 1 ? <LinkedBadge count={count} expanded={info === occ.id} onPress={() => setInfo(info === occ.id ? null : occ.id)} /> : null}
              </View>
              {info === occ.id && count > 1 ? <LinkedInfo text={linkedInfo(section.kind, count)} onMakeUnique={() => makeUniqueAt(occ.id)} /> : null}
              <View style={[styles.card, count > 1 && styles.linked]} testID="section-card">
                {section.lines.map((line) => {
                  const key = `${occ.id}:${line.id}`;
                  const here = (p: { sectionId: string; lineId: string } | null) => p?.sectionId === section.id && p.lineId === line.id;
                  if (mode === 'chords') {
                    return (
                      <ChordLine
                        key={line.id}
                        mode="chords"
                        text={line.text}
                        chords={line.chords}
                        selectedChordId={here(selected) ? selected?.chordId : undefined}
                        targetOffset={here(picker) ? picker?.offset : undefined}
                        onTapOffset={(offset, pageY) => tapOffset(section.id, line.id, offset, pageY)}
                        onTapChord={(chord, pageY) => tapOffset(section.id, line.id, chord.offset, pageY)}
                      />
                    );
                  }
                  return (
                    <ChordLine key={line.id} mode="lyrics" text={line.text} chords={line.chords}>
                      <LineField
                        text={line.text}
                        handleRef={(h) => (h ? handles.current.set(key, h) : handles.current.delete(key))}
                        onChangeText={(text) => apply(typeText(latest.current, section.id, line.id, text), occ.id)}
                        onEnter={(at) => apply(enter(latest.current, section.id, line.id, at), occ.id)}
                        onFocus={() => setTyping(true)}
                        onBackspace={(selection) => {
                          const edited = backspace(latest.current, section.id, line.id, selection);
                          if (!edited) return false;
                          apply(edited, occ.id);
                          return true;
                        }}
                      />
                    </ChordLine>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
      {mode === 'lyrics' ? (
        <View style={[styles.barSlot, { paddingBottom: barPadBottom }]}>
          <SectionBar onAdd={addFromBar} chorusLabel={chorusButtonLabel(song)} onHideKeyboard={keyboardShown ? Keyboard.dismiss : undefined} />
          {toast && !historyOpen ? <Toast text={toast.text} onUndo={toast.removed ? undoRemove : undefined} bottom={barPadBottom + BAR_HEIGHT + TOAST_GAP} /> : null}
        </View>
      ) : null}
      {mode === 'chords' && !picker && !selected ? (
        <View style={[styles.hintWrap, { bottom: 14 + insets.bottom }]} pointerEvents="none">
          <View style={styles.hint} testID="chord-hint">
            <Text style={styles.spark}>✦</Text>
            <Text style={styles.hintText}>Tap any letter to drop a chord. Tap a chord to slide or swap it.</Text>
          </View>
        </View>
      ) : null}
      {mode === 'chords' && selectedView ? (
        <ChordEditSheet
          symbol={selectedView.chord.symbol}
          context={letterContext(selectedView.line.text, selectedView.chord.offset)}
          canLeft={nudgeable.left}
          canRight={nudgeable.right}
          onNudge={nudge}
          onSwap={swap}
          onDelete={remove}
          onClose={() => setSelected(null)}
        />
      ) : null}
      {picker && pickerLine ? (
        <ChordPicker
          key={`${picker.sectionId}:${picker.lineId}:${picker.offset}:${picker.replace ?? ''}`}
          swapping={picker.replace !== undefined}
          context={letterContext(pickerLine.text, picker.offset)}
          used={usedChords(song)}
          songKey={song.key}
          onPlace={place}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {historyOpen ? <HistorySheet song={song} versions={saved} now={now()} onSave={(name) => void saveVersion(name)} onCompare={openCompare} onClose={() => setHistoryOpen(false)} toast={toast?.text} /> : null}
      {compare ? <CompareView review={compare.review} summary={compare.summary} onClose={() => setCompare(null)} onRestore={(kept) => void restore(kept)} /> : null}
      {toast && mode === 'chords' && !historyOpen ? <Toast text={toast.text} onUndo={toast.removed ? undoRemove : undefined} bottom={selectedView ? TOAST_ABOVE_SHEET : !picker ? TOAST_ABOVE_HINT + insets.bottom : undefined} /> : null}
    </KeyboardAvoidingView>
  );
}

/** The web build (tests only) would draw the browser's focus ring around the title. */
const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  hdr: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: color.border },
  padded: { paddingHorizontal: 16 },
  // The gap under the top row folds away with the rest.
  more: { paddingTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
  backRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 12, minHeight: 44, borderRadius: 14 },
  pressed: { opacity: 0.6 },
  grow: { flex: 1 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 34, lineHeight: 38, color: color.ink, fontWeight: '600' },
  crumb: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  title: { ...noOutline, fontSize: 32, lineHeight: 38, fontWeight: '800', color: color.ink, padding: 0 },
  save: { marginTop: 8, fontSize: 12, color: color.muted },
  hintWrap: { position: 'absolute', left: 12, right: 12, bottom: 14, alignItems: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: COLUMN, backgroundColor: color.ink, borderRadius: 22, paddingVertical: 13, paddingHorizontal: 16 },
  spark: { fontSize: 22, color: color.sparkle },
  hintText: { flex: 1, fontSize: 14, lineHeight: 19, color: '#fff' },
  doc: { flex: 1 },
  docInner: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 160 },
  /** Room under the last line so a tap near the end can scroll it up above the picker. */
  docChords: { paddingBottom: 560 },
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', gap: 8, marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  stag: { fontSize: 14, fontWeight: '800', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, overflow: 'hidden', transform: [{ rotate: '-2deg' }] },
  linked: { borderStyle: 'dashed', borderColor: color.linked },
  barSlot: { paddingHorizontal: 12, paddingTop: 6 },
  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: color.ink, marginBottom: 6 },
  emptyText: { fontSize: 14, lineHeight: 20, color: color.muted, textAlign: 'center' },
  card: {
    backgroundColor: color.card,
    borderWidth: 2,
    borderColor: color.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    shadowColor: color.shadow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
});
