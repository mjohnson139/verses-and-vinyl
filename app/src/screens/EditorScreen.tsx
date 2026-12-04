import { touch } from '@verses-and-vinyl/domain';
import type { SectionKind, Song } from '@verses-and-vinyl/domain';
import type { ElementRef } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TextStyle } from 'react-native';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChordEditSheet } from '../editor/ChordEditSheet';
import { ChordLine } from '../editor/ChordLine';
import type { ChordMode } from '../editor/ChordLine';
import { ChordPicker } from '../editor/ChordPicker';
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
import { Toast } from '../ui/Toast';
import { COLUMN, color } from '../ui/theme';

interface Props {
  initial: Song;
  status: SaveStatus;
  /** Every committed change, already stamped with `touch`. */
  onChange: (song: Song) => void;
  onBack: (song: Song) => void;
}

const now = () => Date.now();

/** Prototype `flash`: a message lingers 2.4 s, with an Undo 4.5 s. */
const TOAST_MS = 2400;
const TOAST_UNDO_MS = 4500;
/** Where the toast sits so it clears the edit sheet, or the hint bar. */
const TOAST_ABOVE_SHEET = 168;
const TOAST_ABOVE_HINT = 84;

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
export function EditorScreen({ initial, status, onChange, onBack }: Props) {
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
  const [mode, setMode] = useState<ChordMode>('lyrics');
  const [picker, setPicker] = useState<PickerState | null>(null);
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
  const changeMode = (next: ChordMode) => {
    if (next === mode) return;
    Keyboard.dismiss();
    setPicker(null);
    setSelected(null);
    hideToast();
    setMode(next);
  };
  // Undo and Redo (prototype `undo`, `redo`, `setSong`): a step back is a change too, stamped and saved like
  // any other. It closes the picker and the edit sheet, and the toast, whose Undo would now say the wrong thing.
  const step = (move: typeof undo) => {
    const next = move(latestHistory.current, (s) => touch(s, now()));
    if (next === latestHistory.current) return;
    setPicker(null);
    setSelected(null);
    hideToast();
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
  const selectedView = selected ? findSelected(song, selected) : null;
  const nudgeable = selectedView ? canNudge(selectedView.line, selectedView.chord) : { left: false, right: false };
  const pickerLine = picker ? song.sections[picker.sectionId]?.lines.find((l) => l.id === picker.lineId) : undefined;
  const isNew = !initial.title && Object.values(initial.sections).every((s) => s.lines.every((l) => !l.text));

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="editor">
      <View style={styles.hdr}>
        <View style={[styles.column, styles.padded, styles.row]}>
          {/* The arrow and "My Songs" are one button. */}
          <Pressable
            style={({ pressed }) => [styles.backRow, pressed && styles.pressed]}
            onPress={() => onBack(song)}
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
          <HistoryButtons canUndo={canUndo(history)} canRedo={canRedo(history)} onUndo={() => step(undo)} onRedo={() => step(redo)} />
        </View>
        <View style={[styles.column, styles.padded]}>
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
          />
          <SongDetails song={song} onChange={(edit, key) => commit(edit(latest.current), key)} />
          <Text style={styles.save}>✦ {SAVE_TEXT[status]}</Text>
          <ModeSwitch mode={mode} onChange={changeMode} />
        </View>
      </View>
      <ScrollView
        ref={doc}
        style={styles.doc}
        contentContainerStyle={[styles.column, styles.docInner, mode === 'chords' && styles.docChords]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => (docScroll.current = e.nativeEvent.contentOffset.y)}
        onLayout={() => doc.current?.measure?.((_x, _y, _w, _h, _px, py) => (docTop.current = py))}
      >
        {song.arrangement.map((occ) => {
          const section = song.sections[occ.sectionId];
          if (!section) return null;
          const [bg, ink] = TAG[section.kind];
          return (
            <View key={occ.id} style={styles.sec}>
              <View style={styles.sechd}>
                <Text style={[styles.stag, { backgroundColor: bg, color: ink }]}>{section.name}</Text>
              </View>
              <View style={styles.card}>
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
      {mode === 'chords' && !picker && !selected ? (
        <View style={styles.hintWrap} pointerEvents="none">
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
      {toast ? <Toast text={toast.text} onUndo={toast.removed ? undoRemove : undefined} bottom={selectedView ? TOAST_ABOVE_SHEET : mode === 'chords' && !picker ? TOAST_ABOVE_HINT : undefined} /> : null}
    </KeyboardAvoidingView>
  );
}

/** The web build (tests only) would draw the browser's focus ring around the title. */
const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  hdr: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: color.border, gap: 10 },
  padded: { paddingHorizontal: 16 },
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
  sechd: { flexDirection: 'row', marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  stag: { fontSize: 14, fontWeight: '800', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, overflow: 'hidden', transform: [{ rotate: '-2deg' }] },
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
