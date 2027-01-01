import { buildReview, checkpoint, makeVersion, touch } from '@verses-and-vinyl/domain';
import { onActionRejected, runSongAction } from '../store/actions';
import type { OnBandAction } from '../store/actions';
import type { SongEntry } from '../store';
import type { Band, ID, Section, Review, Song, Version } from '@verses-and-vinyl/domain';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { KeyboardAwareScrollView, KeyboardGestureArea, KeyboardStickyView, useKeyboardHandler, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { deleteAt, moveAt } from '../editor/arrange';
import { ArrangeButton, ArrangeSheet } from '../editor/ArrangeSheet';
import { ChordEditSheet } from '../editor/ChordEditSheet';
import { ChordLine } from '../editor/ChordLine';
import { ChordFlight } from '../editor/ChordFlight';
import type { Flight } from '../editor/ChordFlight';
import { flightLanding } from '../editor/chordFlightPath';
import { ChordPicker } from '../editor/ChordPicker';
import { ExportButton, ExportSheet } from '../editor/ExportSheet';
import { HelperButton } from '../helper/HelperButton';
import { HelperSheet } from '../helper/HelperSheet';
import type { HelperReviewStart } from '../helper/HelperSheet';
import { ReviewBar } from '../helper/ReviewBar';
import { ReviewView } from '../helper/ReviewView';
import { applyReview } from '../helper/reviewPlay';
import { useHelperReview } from '../helper/useHelperReview';
import { useHelperEnabled } from '../helper/useHelper';
import type { ChordIdeasForLine } from '../helper/useHelperTools';
import type { Point } from '../editor/ChordPicker';
import { CompareView } from '../editor/CompareView';
import { HistoryButton } from '../editor/HistoryButton';
import { AddToAlbumButton } from '../library/AddToAlbumSheet';
import { HistorySheet } from '../editor/HistorySheet';
import { TOAST, compareSummary, restorePlan, shouldCheckpoint } from '../editor/historySheet';
import type { VersionsPort } from '../editor/historySheet';
import { HistoryButtons } from '../editor/HistoryButtons';
import { canRedo, canUndo, record, redo, startHistory, stepKey, undo } from '../editor/history';
import type { History } from '../editor/history';
import { ModeSwitch } from '../editor/ModeSwitch';
import type { EditorMode } from '../editor/ModeSwitch';
import { SoundPanel } from '../editor/SoundPanel';
import { AddWordsButton, BarChords, BarsButton, SectionChartSheet } from '../editor/SectionChartSheet';
import { noteToShow, onlyBars, showsBarChords } from '../editor/sectionChart';
import { SongDetails } from '../editor/SongDetails';
import { SongTitle } from '../editor/SongTitle';
import { LineField } from '../editor/LineField';
import type { LineFieldHandle } from '../editor/LineField';
import { backspace, enter, typeText, withEditableLines } from '../editor/lineEdit';
import type { LineEdit } from '../editor/lineEdit';
import { canNudge, findSelected, letterContext, nudgeSelected, placeFromPicker, removeSelected, scrollForTap, tapLetter, undoRemoval, usedChords } from '../editor/chordMode';
import type { PickerState, RemovedChord, SelectedChord } from '../editor/chordMode';
import type { SaveStatus } from '../library/autosave';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnUI } from 'react-native-worklets';
import Animated, { FadeInDown, FadeOut, LayoutAnimationConfig, measure, scrollTo, useAnimatedReaction, useAnimatedRef, useDerivedValue, useReducedMotion, useScrollViewOffset, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { BAR_HEIGHT, BAR_KEYBOARD_GAP, BAR_REST_GAP, CARET_CLEARANCE, LYRIC_NATIVE_ID, barOpenedOffset, foldAmount } from '../editor/keyboardLayout';
import { LinkedBadge } from '../editor/LinkedBadge';
import { LinkedInfo } from '../editor/LinkedInfo';
import { SectionBar } from '../editor/SectionBar';
import { NO_SECTIONS, chorusButtonLabel, fromBar, linkedInfo, noSectionsHint, playCounts, uniqueAt } from '../editor/sections';
import type { BarAction } from '../editor/sections';
import { SECTION_TAG } from '../editor/sectionTag';
import { Toast } from '../ui/Toast';
import { Fold } from '../ui/Fold';
import { haptic } from '../ui/haptics';
import { duration, easing, spring, timing } from '../ui/motion';
import { Reveal } from '../ui/Reveal';
import { useKeyboardShown } from '../ui/useKeyboardShown';
import type { Rect } from '../ui/popoverLayout';
import { DotGrid } from '../ui/DotGrid';
import { BackIcon, SparkIcon } from '../ui/icons';
import { COLUMN, cardShadow, color, line, radius } from '../ui/theme';

interface Props {
  initial: Song;
  status: SaveStatus;
  /** Every committed change, already stamped with `touch`. */
  onChange: (song: Song) => void;
  onBack: (song: Song) => void;
  /** The song's saved versions. */
  versions: VersionsPort;
  /** Two panes: My Songs is always on screen, so the back row is not shown. */
  hideBack?: boolean;
  /** Where Back goes, shown next to the arrow: "My Songs" (default), "Demos", "Album" or "Albums". */
  backTo?: string;
  /** The saved bands, and the Band card's changes to them. */
  bands: Band[];
  onBandAction: OnBandAction;
  /** Every other song's row, so the Band card can count the songs that use a band. */
  otherSongs: readonly Pick<SongEntry, 'bandId'>[];
  /** The header's album button: opens Add to album for this song. */
  onAddToAlbum: () => void;
  /** The Band card's "Edit band". */
  onEditBand?: (bandId: string) => void;
  /** "Ask for players" on the Band card: set only while the helper is on. */
  onAskBand?: () => void;
  /** The tab to open on, so a copy of the song that the app puts back (after Ask) keeps the tab. */
  initialMode?: EditorMode;
  onModeChange?: (mode: EditorMode) => void;
  /** Applied to each song the editor shows, so Undo or a version restore cannot link a deleted band (#215). */
  heal?: (song: Song) => Song;
  /** The song column's largest width (pt). */
  column?: number;
  /** An Ask step that changed this song or its band: the header's Undo and Redo take it back when the editor has no step of its own. */
  askHistory?: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };
  /** Opens the Ask sheet: the helper for the app (albums, new songs), not for this song. */
}

const now = () => Date.now();

const { stiffness, damping, mass } = spring.glide;
/** A new section rises about 16 pt as it fades in; one that leaves (Undo of an add) fades out. */
// On the web build (tests only) a section is hidden until its entering animation starts, so the new line could not take focus.
const SECTION_IN = Platform.OS === 'web' ? undefined : FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: 16 }] }).springify().stiffness(stiffness).damping(damping).mass(mass);
const SECTION_OUT = FadeOut.duration(duration.quick).easing(easing.exit);

/** Prototype `flash`: a message lingers 2.4 s, with an Undo 4.5 s. */
const TOAST_MS = 2400;
const TOAST_UNDO_MS = 4500;
/** Where the toast sits so it clears the edit sheet, or the hint bar. */
const TOAST_ABOVE_SHEET = 168;
const TOAST_ABOVE_HINT = 84;
/** The gap between the section bar and the toast above it. */
const TOAST_GAP = 10;
/** Over the Arrange sheet, the toast sits near the top, on the scrim the sheet (at most 80% high) leaves clear. */
const TOAST_OVER_SHEET = 12;

interface EditorToast {
  text: string;
  /** Its Undo brings back a removed chord (#34's own undo). */
  removed?: RemovedChord;
  /** Its Undo is the header's Undo (a deleted part, prototype `tundo`). */
  history?: boolean;
}

const SAVE_TEXT: Record<SaveStatus, string> = {
  saving: 'Saving…',
  saved: 'Saved on this device',
  error: "Couldn't save. Will retry",
};

/**
 * The song editor: the title, then each section in play order with one
 * wrapping text field per lyric line. Enter, Backspace and paste are decided
 * by `editor/lineEdit`; this screen applies the result and moves focus.
 */
export function EditorScreen({ initial, status, onChange, onBack, versions, hideBack, backTo = 'My Songs', onAddToAlbum, column = COLUMN, bands, onBandAction, otherSongs, onEditBand, onAskBand, initialMode = 'lyrics', onModeChange, heal = (s) => s, askHistory }: Props) {
  // The helper's entry point: nothing renders unless the switch is on and a key is saved.
  const helperOn = useHelperEnabled();
  const [helperOpen, setHelperOpen] = useState(false);
  // The line the songwriter last touched, and the chords the helper made for a line (#64).
  const [lastLineId, setLastLineId] = useState<string | null>(null);
  const [chordIdeas, setChordIdeas] = useState<ChordIdeasForLine | null>(null);
  // Switching the helper off drops its ideas (React's adjust-state-while-rendering pattern).
  if (!helperOn && chordIdeas) setChordIdeas(null);
  // An open helper review (#63): the song is read-only until it is applied or discarded.
  const [helperReview, setHelperReview] = useState<HelperReviewStart | null>(null);
  const columnStyle = { maxWidth: column };
  // Undo and Redo (editor/history): the stack lives while this song is open, as in the prototype.
  const [history, setHistory] = useState(() => startHistory(withEditableLines(initial)));
  const song = history.present;
  // The latest history and song, so two quick keys never edit a stale copy.
  const latestHistory = useRef(history);
  const latest = useRef(song);
  const show = (stepped: History<Song>) => {
    const present = heal(stepped.present);
    const next = present === stepped.present ? stepped : { ...stepped, present };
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
  // The occurrences drawn before the latest change to the arrangement, so only a new one slides in (not the song opening).
  const arrangementIds = song.arrangement.map((o) => o.id).join('\u0000');
  const [occurrences, setOccurrences] = useState({ ids: arrangementIds, before: arrangementIds });
  if (occurrences.ids !== arrangementIds) setOccurrences({ ids: arrangementIds, before: occurrences.ids });
  const knownOcc = occurrences.before.split('\u0000');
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
  // The title as typed: `renameSong` trims it, so a trailing space would vanish before the next letter. It shows
  // while it still means the stored title; an Undo or a restore shows the stored one.
  const [titleDraft, setTitleDraft] = useState(song.title);
  const titleShown = titleDraft.trim() === song.title ? titleDraft : song.title;
  const [mode, setMode] = useState<EditorMode>(initialMode);
  // The Key & tempo sheet: opened by the pills under the title, or by the Key field on the Sound tab.
  const [detailsOpen, setDetailsOpen] = useState(false);
  // The part whose bar map sheet is open (#264).
  const [chartOcc, setChartOcc] = useState<ID | null>(null);
  // Parts with only bars where the songwriter asked for a line to write on.
  const [withWords, setWithWords] = useState<ReadonlySet<ID>>(new Set());
  const addWords = (occId: ID, section: Section) => {
    setWithWords((prev) => new Set(prev).add(section.id));
    pending.current = { key: `${occId}:${section.lines[0]?.id}`, at: 0 };
  };
  const openChart = (occId: ID) => {
    Keyboard.dismiss();
    setPicker(null);
    setSelected(null);
    setChartOcc(occId);
  };
  // The occurrence whose "Linked ×N" banner is open (prototype `S.info`).
  const [info, setInfo] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const keyboardShown = useKeyboardShown();
  const [picker, setPicker] = useState<PickerState | null>(null);
  // Where the picker's letter is on screen, for its popover to point at. Measured by the letter's line.
  const [pickerAnchor, setPickerAnchor] = useState<{ box: Rect; pillY: number } | null>(null);
  if (!picker && pickerAnchor) setPickerAnchor(null);
  const measureTarget = (box: Rect, pillY: number) => setPickerAnchor({ box, pillY });
  // A placed chord flying from its chip to its letter, and the line it lands on.
  const [flight, setFlight] = useState<(Flight & { lineKey: string }) | null>(null);
  const flightId = useRef(0);
  // The copy of the section the picker's letter was tapped in: a linked section is drawn once per copy.
  const [pickerOcc, setPickerOcc] = useState<string | null>(null);
  const closePicker = useCallback(() => setPicker(null), []);
  // A rotation or split-view resize moves the letter out from under the popover's arrow.
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const windowSize = `${windowWidth}x${windowHeight}`;
  const [pickerWindow, setPickerWindow] = useState(windowSize);
  if (pickerWindow !== windowSize) {
    setPickerWindow(windowSize);
    if (picker) setPicker(null);
  }
  const reducedMotion = useReducedMotion();
  const helperPlay = useHelperReview(helperReview?.review ?? null, reducedMotion);
  // While the keyboard is up for a lyric line, the header folds to its top row so the song has room
  // (owner, 2026-12-04). The fold follows the keyboard frame by frame. Not for the title or the tempo
  // field: the keyboard going down ends it. The chord picker doesn't fold it (#79).
  const { progress: keyboardProgress } = useReanimatedKeyboardAnimation();
  const lyricFocus = useSharedValue(0);
  const fold = useDerivedValue(() => foldAmount(lyricFocus.get(), keyboardProgress.get()));
  useKeyboardHandler(
    {
      onEnd: (e) => {
        'worklet';
        if (e.progress === 0) lyricFocus.set(0);
      },
    },
    [],
  );
  // With the keyboard already up the fold eases in by itself; otherwise it rides the keyboard as it rises.
  // Decided on the UI thread: reading the keyboard's progress from here would block while it moves.
  const focusLyric = () =>
    scheduleOnUI(() => {
      'worklet';
      lyricFocus.set(keyboardProgress.get() > 0 ? withTiming(1, timing.base) : 1);
    });
  const focusTitle = () => lyricFocus.set(withTiming(0, timing.base));
  const [selected, setSelected] = useState<SelectedChord | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<EditorToast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const flash = (next: EditorToast) => {
    clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), next.removed || next.history ? TOAST_UNDO_MS : TOAST_MS);
  };
  // A change the catalog refused (a bug, not a mistake of the songwriter's): say so, never fail quietly.
  useEffect(() => onActionRejected((text) => flash({ text })), []);
  const hideToast = () => {
    clearTimeout(toastTimer.current);
    setToast(null);
  };
  const openExport = () => {
    Keyboard.dismiss();
    setPicker(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    setExporting(true);
  };
  // A section added from the bar scrolls into view once it has laid out.
  const scrollToEnd = useRef(false);
  // The Arrange sheet (prototype `S.arr`) and the part it highlights. The sheet stays mounted while it closes.
  const [arrange, setArrange] = useState<{ open: boolean; focusId: ID | null }>({ open: false, focusId: null });
  // A sheet drawn in the page (Arrange, History) covers the song: it is out of reach behind it, and the toast moves above the sheet.
  const covered = arrange.open || historyOpen;
  // Each part's top in the song, so Done can scroll the highlighted one into view.
  const sectionTops = useRef(new Map<ID, number>());
  const changeMode = (next: EditorMode) => {
    if (next === mode) return;
    Keyboard.dismiss();
    setPicker(null);
    setFlight(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    scrollToEnd.current = false;
    setMode(next);
    onModeChange?.(next);
  };
  // Undo and Redo (prototype `undo`, `redo`, `setSong`): a step back is a change too, stamped and saved like
  // any other. It closes the picker and the edit sheet, and the toast, whose Undo would now say the wrong thing.
  const step = (move: typeof undo) => {
    const next = move(latestHistory.current, (s) => touch(s, now()));
    if (next === latestHistory.current) return;
    setPicker(null);
    setFlight(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    scrollToEnd.current = false;
    show(next);
  };
  // Where the song is scrolled, so a tap can bring its letter up clear of the sheets.
  const doc = useAnimatedRef<KeyboardAwareScrollViewRef>();
  const docOffset = useScrollViewOffset(doc);
  // The tapped letter's scroll runs as the sheet's spring, so the scroll, the sheet and the fold are one motion.
  const scrollTarget = useSharedValue(0);
  useAnimatedReaction(
    () => scrollTarget.get(),
    (y, previous) => {
      if (previous !== null) scrollTo(doc, 0, y, false);
    },
  );
  // On the UI thread: the song's top on screen is measured at the tap (the header is still then), and the scroll
  // starts from where the song is. Nothing is read back on the JS thread.
  const scrollToTap = (pageY: number) => {
    'worklet';
    const top = measure(doc);
    if (!top) return;
    const from = docOffset.get();
    scrollTarget.set(from);
    scrollTarget.set(withSpring(scrollForTap(from, pageY, top.pageY), spring.sheet));
  };
  const tapOffset = (occId: string, sectionId: string, lineId: string, offset: number, pageY?: number) => {
    const focus = tapLetter(latest.current, { sectionId, lineId }, offset);
    setLastLineId(lineId);
    setPickerOcc(occId);
    setPicker('picker' in focus ? focus.picker : null);
    setSelected('selected' in focus ? focus.selected : null);
    if ('picker' in focus) haptic.tick();
    // The picker is a popover at the letter, so the song stays still. The edit sheet sits at the bottom, so a
    // selected chord scrolls up clear of it.
    if (pageY !== undefined && 'selected' in focus) scheduleOnUI(scrollToTap, pageY);
  };
  const place = (symbol: string, from?: Point) => {
    const placed = picker && placeFromPicker(latest.current, picker, symbol);
    setPicker(null);
    if (!placed || !commit(placed.song)) return;
    if (from && pickerAnchor && pickerOcc && !reducedMotion) {
      // The chord flies from the chip to its letter; its pill pops in, with the haptic, as it lands.
      const to = flightLanding(pickerAnchor.box, pickerAnchor.pillY, symbol);
      setFlight({ id: ++flightId.current, symbol, from, to, lineKey: `${pickerOcc}:${picker.lineId}` });
    } else haptic.land();
  };
  const landed = (id: number) => {
    setFlight((f) => (f?.id === id ? null : f));
    haptic.land();
  };
  const nudge = (dir: -1 | 1) => {
    const result = selected && nudgeSelected(latest.current, selected, dir);
    if (!result) return;
    if ('song' in result) {
      if (commit(result.song, stepKey.nudge(selected.chordId))) haptic.tick();
    } else {
      haptic.refuse();
      flash({ text: result.message });
    }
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
    haptic.remove();
    setSelected(null);
    flash({ text: 'Chord removed. Undo brings it back.', removed: result.removed });
  };
  const undoRemove = () => {
    const result = toast?.removed ? undoRemoval(latest.current, toast.removed) : null;
    if (result && 'message' in result) return flash({ text: result.message });
    if (result && commit(result.song)) haptic.land();
    hideToast();
  };
  const addFromBar = (action: BarAction) => {
    const r = fromBar(latest.current, action);
    if (commit(r.song)) haptic.section();
    if (r.focus) pending.current = { key: `${r.focus.occurrenceId}:${r.focus.lineId}`, at: 0 };
    if (r.message) flash({ text: r.message });
    // A new first line takes focus, and the focus scrolls it clear of the bar; a repeated chorus focuses nothing.
    scrollToEnd.current = !r.focus;
  };
  // Prototype `openArrange`: the keyboard, the picker, the edit sheet and the linked banner close first.
  const openArrange = (occId: ID) => {
    Keyboard.dismiss();
    setPicker(null);
    setFlight(null);
    setSelected(null);
    setInfo(null);
    scrollToEnd.current = false;
    setArrange({ open: true, focusId: occId });
  };
  const moveInArrange = (occId: ID, dir: -1 | 1) => {
    const r = moveAt(latest.current, occId, dir);
    setArrange((a) => ({ ...a, focusId: r.focusId }));
    if (!commit(r.song)) return;
    haptic.tick();
    // A delete's toast would now undo this move instead (the prototype kept it; its Undo would say the wrong thing).
    hideToast();
  };
  const deleteInArrange = (occId: ID) => {
    const r = deleteAt(latest.current, occId);
    if (!r) return;
    setArrange((a) => ({ ...a, focusId: r.focusId }));
    if (commit(r.song)) haptic.remove();
    flash({ text: r.message, history: true });
  };
  // Prototype `adone`: close, and bring the highlighted part to the top of the song.
  const doneArrange = () => {
    setArrange((a) => ({ ...a, open: false }));
    const top = arrange.focusId ? sectionTops.current.get(arrange.focusId) : undefined;
    if (top !== undefined) doc.current?.scrollTo({ y: top, animated: true });
  };
  const toastUndo = toast?.removed ? undoRemove : toast?.history ? () => step(undo) : undefined;
  const makeUniqueAt = (occId: string) => {
    const r = uniqueAt(latest.current, occId);
    if (!r) return;
    if (commit(r.song)) haptic.section();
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
    // The first line on the screen: a part with only bars draws no lines.
    for (const occ of song.arrangement) {
      const first = song.sections[occ.sectionId]?.lines[0];
      const field = first && handles.current.get(`${occ.id}:${first.id}`);
      if (field) return field.focusAt(0);
    }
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
  const startHelperReview = (start: HelperReviewStart) => {
    Keyboard.dismiss();
    setPicker(null);
    setSelected(null);
    setInfo(null);
    hideToast();
    setHelperOpen(false);
    setHelperReview(start);
    scrollToEnd.current = false;
    doc.current?.scrollTo({ y: 0, animated: false });
  };
  // Apply is one undo step: the kept changes go in with one commit and no key.
  const applyHelperReview = () => {
    if (!helperReview) return;
    if (helperPlay.kept.length === 0) {
      setHelperReview(null);
      return flash({ text: 'No changes kept.' });
    }
    const result = applyReview(helperReview.base, latest.current, helperReview.review, helperPlay.kept);
    setHelperReview(null);
    if (!result.ok) return flash({ text: result.message });
    if (commit(result.song)) {
      haptic.section();
      flash({ text: 'Helper changes added. Undo takes them back.', history: true });
    }
  };
  const selectedView = selected ? findSelected(song, selected) : null;
  const nudgeable = selectedView ? canNudge(selectedView.line, selectedView.chord) : { left: false, right: false };
  const pickerLine = picker ? song.sections[picker.sectionId]?.lines.find((l) => l.id === picker.lineId) : undefined;
  const counts = playCounts(song);
  const barPadBottom = BAR_REST_GAP + insets.bottom;
  const isNew = !initial.title && Object.values(initial.sections).every((s) => s.lines.every((l) => !l.text));

  return (
    // Leaving the song unmounts the screen: its sections, pills, sheet and toast vanish with it instead of fading out over My Songs.
    <LayoutAnimationConfig skipExiting>
      <View style={styles.page} testID="editor">
        {/* Behind the Arrange sheet, the song is out of reach for VoiceOver and TalkBack too. */}
        <View style={styles.hdr} pointerEvents={helperReview ? 'none' : 'auto'} accessibilityElementsHidden={covered || !!helperReview} importantForAccessibility={covered || helperReview ? 'no-hide-descendants' : 'auto'}>
          <View style={[styles.column, columnStyle, styles.padded, styles.row]}>
            {/* The arrow and where it goes ("My Songs", "Demos") are one button. */}
            {hideBack ? null : (
              <Pressable
                style={({ pressed }) => [styles.backRow, pressed && styles.pressed]}
                onPress={leave}
                testID="back"
                accessibilityRole="button"
                accessibilityLabel={`Back to ${backTo}`}
              >
                <View style={styles.back}>
                  <BackIcon color={color.ink} size={22} />
                </View>
                <Text style={styles.crumb}>{backTo}</Text>
              </Pressable>
            )}
            <View style={styles.grow} />
            {helperOn ? <HelperButton onPress={() => setHelperOpen(true)} /> : null}
            <ExportButton onPress={openExport} />
            <HistoryButton onPress={openHistory} />
            <AddToAlbumButton onPress={onAddToAlbum} />
            <HistoryButtons canUndo={canUndo(history) || !!askHistory?.canUndo} canRedo={canRedo(history) || !!askHistory?.canRedo} onUndo={() => (canUndo(history) ? step(undo) : askHistory?.onUndo())} onRedo={() => (canRedo(history) ? step(redo) : askHistory?.onRedo())} />
          </View>
          {/* Folded, not unmounted: the title would autofocus again on a new song. */}
          <Fold amount={fold}>
            <View style={[styles.column, columnStyle, styles.padded, styles.more]}>
              <SongTitle
                value={titleShown}
                onChange={(title) => {
                  setTitleDraft(title);
                  commit(runSongAction(latest.current, 'renameSong', { title }), stepKey.title);
                }}
                onDone={focusFirstLine}
                onFocus={focusTitle}
                autoFocus={isNew}
                editable={!helperReview}
              />
              <SongDetails song={song} onChange={(edit, key) => commit(edit(latest.current), key)} open={detailsOpen} onOpenChange={setDetailsOpen} />
              <View style={styles.saveRow}>
                <SparkIcon color={color.sparkTitle} size={12} />
                <Text style={styles.save}>{SAVE_TEXT[status]}</Text>
              </View>
              <ModeSwitch mode={mode} onChange={changeMode} />
            </View>
          </Fold>
        </View>
        <KeyboardGestureArea
          style={styles.gesture}
          accessibilityElementsHidden={covered}
          importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
          interpolator="ios"
          offset={BAR_KEYBOARD_GAP + BAR_HEIGHT}
          textInputNativeID={LYRIC_NATIVE_ID}
        >
          <DotGrid />
          <KeyboardAwareScrollView
            ref={doc}
            style={styles.doc}
            contentContainerStyle={[styles.column, columnStyle, styles.docInner]}
            bottomOffset={CARET_CLEARANCE}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            // The picker's popover points at a letter: it closes once the song moves under it.
            onScrollBeginDrag={picker ? closePicker : undefined}
            onContentSizeChange={() => {
              if (!scrollToEnd.current) return;
              scrollToEnd.current = false;
              doc.current?.scrollToEnd({ animated: true });
            }}
          >
            {/* A tap on empty space in the song closes the picker; a tap on a letter or a chord is theirs. */}
            <View onStartShouldSetResponder={() => picker !== null} onResponderRelease={closePicker} style={mode === 'chords' && styles.docChords}>
              {helperReview ? (
                <>
                  <Text style={styles.reviewSummary} testID="helper-review-summary">
                    {helperReview.summary}
                  </Text>
                  <ReviewView
                    base={helperReview.base}
                    review={helperReview.review}
                    off={helperPlay.off}
                    play={helperPlay.play}
                    onToggle={helperPlay.toggle}
                    onReveal={(y) => doc.current?.scrollTo({ y: Math.max(0, y - 6), animated: !reducedMotion })}
                  />
                  <View style={styles.reviewRoom} />
                </>
              ) : null}
              {!helperReview && mode === 'sound' ? (
                <SoundPanel
                  editable={!helperReview}
                  song={song}
                  bands={bands}
                  onBandAction={onBandAction}
                  otherSongs={otherSongs}
                  onEditBand={onEditBand}
                  onAskBand={onAskBand}
                  onChange={(edit, key) => commit(edit(latest.current), key)}
                  onOpenKey={() => {
                    Keyboard.dismiss();
                    setDetailsOpen(true);
                  }}
                />
              ) : null}
              {helperReview || mode === 'sound' ? null : song.arrangement.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyTitle}>{NO_SECTIONS}</Text>
                  <Text style={styles.emptyText} testID="no-sections">
                    {noSectionsHint(mode)}
                  </Text>
                </View>
              ) : null}
              {helperReview || mode === 'sound' ? null : song.arrangement.map((occ) => {
                const section = song.sections[occ.sectionId];
                if (!section) return null;
                const [bg, ink] = SECTION_TAG[section.kind];
                const count = counts[section.id] ?? 1;
                return (
                  <Animated.View
                    key={occ.id}
                    style={styles.sec}
                    entering={knownOcc.includes(occ.id) ? undefined : SECTION_IN}
                    exiting={SECTION_OUT}
                    // Relative to the song's content, less its top padding: room above the part once scrolled to.
                    onLayout={(e) => sectionTops.current.set(occ.id, e.nativeEvent.layout.y)}
                  >
                    <View style={styles.sechd}>
                      <Text style={[styles.stag, { backgroundColor: bg, color: ink }]} testID="section-name">
                        {section.name}
                      </Text>
                      {count > 1 ? <LinkedBadge count={count} expanded={info === occ.id} onPress={() => {
                          // The banner pushes the song down, out from under the popover's arrow.
                          closePicker();
                          setInfo(info === occ.id ? null : occ.id);
                        }} /> : null}
                      {mode === 'chords' ? <BarsButton name={section.name} onPress={() => openChart(occ.id)} /> : null}
                      <ArrangeButton tight={mode === 'chords'} name={section.name} onPress={() => openArrange(occ.id)} />
                    </View>
                    <Reveal open={info === occ.id && count > 1}>
                      <LinkedInfo text={linkedInfo(section.kind, count)} onMakeUnique={() => makeUniqueAt(occ.id)} />
                    </Reveal>
                    <View style={[styles.card, count > 1 && styles.linked]} testID="section-card">
                      {showsBarChords(section) || noteToShow(section, mode === 'chords') ? <BarChords section={section} note={noteToShow(section, mode === 'chords')} bold={mode === 'chords'} onPress={() => openChart(occ.id)} /> : null}
                      {onlyBars(section) && !withWords.has(section.id) ? (mode === 'lyrics' ? <AddWordsButton name={section.name} onPress={() => addWords(occ.id, section)} /> : null) : section.lines.map((line) => {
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
                              targetOffset={here(picker) && occ.id === pickerOcc ? picker?.offset : undefined}
                              onTargetMeasured={measureTarget}
                              landing={flight?.lineKey === key}
                              onTapOffset={(offset, pageY) => tapOffset(occ.id, section.id, line.id, offset, pageY)}
                              onTapChord={(chord, pageY) => tapOffset(occ.id, section.id, line.id, chord.offset, pageY)}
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
                              onFocus={() => {
                                focusLyric();
                                setLastLineId(line.id);
                              }}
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
                  </Animated.View>
                );
              })}
            </View>
          </KeyboardAwareScrollView>
          {mode === 'lyrics' && !helperReview ? (
            <KeyboardStickyView style={[styles.barSlot, { paddingBottom: barPadBottom }]} offset={{ closed: 0, opened: barOpenedOffset(insets.bottom) }}>
              {/* Hidden while Arrange is open (prototype `barHTML`), but kept in the layout so the song doesn't move. */}
              <View style={covered && styles.hidden} pointerEvents={covered ? 'none' : 'auto'} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
                <SectionBar onAdd={addFromBar} chorusLabel={chorusButtonLabel(song)} onHideKeyboard={keyboardShown ? Keyboard.dismiss : undefined} />
              </View>
              {toast && !covered ? <Toast text={toast.text} onUndo={toastUndo} bottom={barPadBottom + BAR_HEIGHT + TOAST_GAP} /> : null}
            </KeyboardStickyView>
          ) : null}
        </KeyboardGestureArea>
        {helperReview ? (
          <View style={styles.reviewBar}>
            <ReviewBar
              kept={helperPlay.kept.length}
              total={helperReview.review.changes.length}
              playingAt={helperPlay.play.playing ? helperPlay.play.shown : null}
              bottom={insets.bottom}
              onKeepAll={helperPlay.keepAll}
              onSkipAll={helperPlay.skipAll}
              onSkipPlay={helperPlay.skipPlay}
              onReplay={helperPlay.replay}
              onDiscard={() => setHelperReview(null)}
              onApply={applyHelperReview}
            />
          </View>
        ) : null}
        {mode === 'chords' && !picker && !selected && !covered && !helperReview ? (
          <View style={[styles.hintWrap, { bottom: BAR_REST_GAP + insets.bottom }]} pointerEvents="none">
            <View style={styles.hint} testID="chord-hint">
              <SparkIcon color={color.sparkle} size={20} />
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
        <ChordPicker
          open={picker && pickerLine ? { key: `${picker.sectionId}:${picker.lineId}:${picker.offset}:${picker.replace ?? ''}`, swapping: picker.replace !== undefined, context: letterContext(pickerLine.text, picker.offset) } : null}
          anchor={pickerAnchor?.box ?? null}
          used={usedChords(song)}
          ideas={helperOn && picker && chordIdeas?.lineId === picker.lineId && chordIdeas.text === pickerLine?.text ? chordIdeas.symbols : undefined}
          songKey={song.key}
          onPlace={place}
          onClose={closePicker}
        />
        <ChordFlight flight={flight} onLanded={landed} />
        {compare ? <CompareView review={compare.review} summary={compare.summary} onClose={() => setCompare(null)} onRestore={(kept) => void restore(kept)} /> : null}
        <ArrangeSheet open={arrange.open} song={song} focusId={arrange.focusId} onMove={moveInArrange} onDelete={deleteInArrange} onDone={doneArrange} />
        {toast && mode === 'chords' && !covered ? <Toast text={toast.text} onUndo={toastUndo} bottom={selectedView ? TOAST_ABOVE_SHEET : !picker ? TOAST_ABOVE_HINT + insets.bottom : undefined} /> : null}
        {/* After the sheet, so it stays above it, inside the page's bounds: its Undo can be tapped on Android too. */}
        <HistorySheet open={historyOpen} song={song} versions={saved} now={now()} onSave={(name) => void saveVersion(name)} onCompare={openCompare} onClose={() => setHistoryOpen(false)} />
        {toast && covered ? <Toast text={toast.text} onUndo={toastUndo} top={TOAST_OVER_SHEET} /> : null}
        <SectionChartSheet song={song} occurrenceId={chartOcc} onChange={(edit, key) => commit(edit(latest.current), key)} onClose={() => setChartOcc(null)} />
        <ExportSheet open={exporting} song={song} bands={bands} onClose={() => setExporting(false)} />
        {helperOn ? <HelperSheet open={helperOpen} songId={song.id} getSong={() => latest.current} lastLineId={lastLineId} onChordIdeas={setChordIdeas} onClose={() => setHelperOpen(false)} onReview={startHelperReview} /> : null}
      </View>
    </LayoutAnimationConfig>
  );
}

/** The web build (tests only) would draw the browser's focus ring around the title. */

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  hdr: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: line.width, borderBottomColor: line.color },
  padded: { paddingHorizontal: 16 },
  // The gap under the top row folds away with the rest.
  more: { paddingTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
  backRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 12, minHeight: 44, borderRadius: 14 },
  pressed: { opacity: 0.6 },
  grow: { flex: 1 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  crumb: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8, marginLeft: 2 },
  save: { fontSize: 12, color: color.muted },
  reviewSummary: { fontSize: 15, lineHeight: 21, color: color.muted, marginBottom: 16 },
  reviewRoom: { height: 80 },
  reviewBar: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  hintWrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: COLUMN, backgroundColor: color.ink, borderRadius: 22, paddingVertical: 13, paddingHorizontal: 16 },
  hintText: { flex: 1, fontSize: 14, lineHeight: 19, color: '#fff' },
  gesture: { flex: 1 },
  doc: { flex: 1 },
  docInner: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 160 },
  /** Room under the last line so a chord near the end can scroll up above the edit sheet (with docInner's 160). */
  docChords: { paddingBottom: 400 },
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', gap: 8, marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  stag: { fontSize: 14, fontWeight: '800', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, overflow: 'hidden', transform: [{ rotate: '-2deg' }] },
  linked: { borderStyle: 'dashed', borderColor: color.linked },
  barSlot: { paddingHorizontal: 12, paddingTop: 6 },
  hidden: { opacity: 0 },
  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: color.ink, marginBottom: 6 },
  emptyText: { fontSize: 14, lineHeight: 20, color: color.muted, textAlign: 'center' },
  card: {
    backgroundColor: color.card,
    borderWidth: line.width,
    borderColor: line.color,
    borderRadius: radius.card,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    ...cardShadow,
  },
});
