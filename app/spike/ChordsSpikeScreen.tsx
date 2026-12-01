/**
 * Throwaway (#33 spike, removed by #34): compares two ways of drawing chords
 * over wrapped lyric lines on a real device.
 * A: `ChordLine` (the editable field with a measured mirror; the decision).
 * B: the prototype's Chords-mode layout, one view per letter in wrapping rows.
 * Reached by a long-press on the "My Songs" heading.
 */
import { placeChord, retargetChords } from '@verses-and-vinyl/domain';
import type { ChordAnchor, LyricLine } from '@verses-and-vinyl/domain';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChordLine } from '../src/editor/ChordLine';
import type { ChordMode } from '../src/editor/ChordLine';
import { LineField } from '../src/editor/LineField';
import { cells } from '../src/editor/chordLayout';
import { lyricFont } from '../src/editor/lyricText';
import { color } from '../src/ui/theme';
import { SAMPLES, longSong } from './samples';

type Approach = 'both' | 'a' | 'b';
const APPROACH_LABEL: Record<Approach, string> = { both: 'A and B', a: 'A only', b: 'B only' };
const NEXT_APPROACH: Record<Approach, Approach> = { both: 'a', a: 'b', b: 'both' };
const noop = () => {};
const noBackspace = () => false;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function Chip({ label, on, onPress, testID }: { label: string; on?: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button" style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** Approach B: words that never break, letters that are each a button, the pill a child of its letter. */
function LetterRows({ line, onTap, onLaidOut }: { line: LyricLine; onTap: (offset: number) => void; onLaidOut?: () => void }) {
  const by = new Map(line.chords.map((c) => [c.offset, c]));
  const words: { key: string; space: boolean; cells: ReturnType<typeof cells> }[] = [];
  for (const cell of cells(line.text)) {
    const last = words[words.length - 1];
    if (cell.space) words.push({ key: `s${cell.offset}`, space: true, cells: [cell] });
    else if (last && !last.space) last.cells.push(cell);
    else words.push({ key: `w${cell.offset}`, space: false, cells: [cell] });
  }
  const cell = (ch: string, offset: number, end = false) => {
    const chord = by.get(offset);
    return (
      <Pressable key={offset} onPress={() => onTap(offset)} style={[styles.bCell, end && styles.bEnd]} testID="b-cell">
        <Text style={[styles.bText, end && styles.bEndText]}>{ch}</Text>
        {chord ? (
          <View style={styles.bPill} pointerEvents="none">
            <Text style={styles.pillText}>{chord.symbol}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  };
  return (
    <View style={styles.bLine} onLayout={onLaidOut}>
      {words.map((w) => (
        <View key={w.key} style={styles.bWord}>
          {w.cells.map((c) => cell(c.ch, c.offset))}
        </View>
      ))}
      <View style={styles.bWord}>{cell('+', line.text.length, true)}</View>
    </View>
  );
}

function SampleLine({ initial, mode, approach, showMirror, onTapped, onPlacedA, onLaidOutB }: {
  initial: LyricLine;
  mode: ChordMode;
  approach: Approach;
  showMirror: boolean;
  onTapped: (text: string, offset: number) => void;
  onPlacedA?: () => void;
  onLaidOutB?: () => void;
}) {
  const [line, setLine] = useState(initial);
  const tap = (offset: number) => {
    setLine((l) => placeChord(l, offset, 'C').line);
    onTapped(line.text, offset);
  };
  const editChord = (c: ChordAnchor) => onTapped(line.text, c.offset);
  return (
    <View style={styles.pair}>
      {approach !== 'b' ? (
        <View style={styles.card}>
          <Text style={styles.tag}>A</Text>
          <ChordLine text={line.text} chords={line.chords} mode={mode} showMirror={showMirror} onTapOffset={tap} onTapChord={editChord} onPlaced={onPlacedA}>
            <LineField
              text={line.text}
              handleRef={noop}
              onChangeText={(text) => setLine((l) => ({ ...l, text, chords: retargetChords(l.text, text, l.chords) }))}
              onEnter={noop}
              onBackspace={noBackspace}
            />
          </ChordLine>
        </View>
      ) : null}
      {approach !== 'a' ? (
        <View style={styles.card}>
          <Text style={styles.tag}>B</Text>
          <LetterRows line={line} onTap={tap} onLaidOut={onLaidOutB} />
        </View>
      ) : null}
    </View>
  );
}

/** Times a whole song: from the toggle until every line has reported once. */
function useTimer() {
  const [result, setResult] = useState<string | null>(null);
  const run = useRef<{ start: number; a: Set<string>; b: Set<string>; wantA: number; wantB: number; aMs?: number; bMs?: number } | null>(null);
  const start = (wantA: number, wantB: number) => {
    run.current = { start: now(), a: new Set(), b: new Set(), wantA, wantB };
    setResult('Laying out…');
  };
  const report = useCallback((kind: 'a' | 'b', id: string) => {
    const r = run.current;
    if (!r) return;
    const seen = kind === 'a' ? r.a : r.b;
    if (seen.has(id)) return;
    seen.add(id);
    const ms = Math.round(now() - r.start);
    if (kind === 'a' && seen.size === r.wantA) r.aMs = ms;
    if (kind === 'b' && seen.size === r.wantB) r.bMs = ms;
    const doneA = !r.wantA || r.aMs !== undefined;
    const doneB = !r.wantB || r.bMs !== undefined;
    if (doneA && doneB) {
      const parts = [r.wantA ? `A: ${r.aMs} ms` : '', r.wantB ? `B: ${r.bMs} ms` : ''].filter(Boolean);
      setResult(`Laid out 60 lines in ${parts.join(' · ')}`);
      run.current = null;
    }
  }, []);
  return { result, start, report };
}

export function ChordsSpikeScreen({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<ChordMode>('lyrics');
  const [mirror, setMirror] = useState(true);
  const [approach, setApproach] = useState<Approach>('both');
  const [long, setLong] = useState(0);
  const [lastTap, setLastTap] = useState<string | null>(null);
  const timer = useTimer();
  const onTapped = (text: string, offset: number) => {
    const ch = Array.from(text.slice(offset))[0];
    setLastTap(`Last tap: offset ${offset} (${ch === undefined ? 'end of line' : `"${ch}"`})`);
  };
  const startLong = (nextApproach = approach, show = true) => {
    if (!show) return setLong(0);
    setLong((n) => n + 1);
    timer.start(nextApproach !== 'b' ? 60 : 0, nextApproach !== 'a' ? 60 : 0);
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.column} keyboardShouldPersistTaps="handled" testID="chords-spike">
      <Pressable onPress={onBack} testID="spike-back" accessibilityRole="button" style={styles.back}>
        <Text style={styles.backText}>‹ Back</Text>
      </Pressable>
      <Text style={styles.h1}>Chords spike (#33)</Text>
      <Text style={styles.sub}>Red ghost text should sit exactly on the black text. Pills should sit over the right letters.</Text>
      <View style={styles.chips}>
        <Chip testID="spike-mode" label={mode === 'lyrics' ? 'Mode: Lyrics' : 'Mode: Chords'} on={mode === 'chords'} onPress={() => setMode(mode === 'lyrics' ? 'chords' : 'lyrics')} />
        <Chip testID="spike-mirror" label="Show mirror" on={mirror} onPress={() => setMirror(!mirror)} />
        <Chip
          testID="spike-approach"
          label={APPROACH_LABEL[approach]}
          onPress={() => {
            const next = NEXT_APPROACH[approach];
            setApproach(next);
            if (long) startLong(next);
          }}
        />
        <Chip testID="spike-long" label="60-line song" on={long > 0} onPress={() => startLong(approach, long === 0)} />
      </View>
      {lastTap ? (
        <Text style={styles.note} testID="spike-last-tap">
          {lastTap}
        </Text>
      ) : null}
      {long ? (
        <View key={`long-${long}-${mode}`}>
          <Text style={styles.note} testID="spike-cost">
            {timer.result}
          </Text>
          {longSong().map((l) => (
            <SampleLine
              key={l.id}
              initial={l}
              mode={mode}
              approach={approach}
              showMirror={mirror}
              onTapped={onTapped}
              onPlacedA={() => timer.report('a', l.id)}
              onLaidOutB={() => timer.report('b', l.id)}
            />
          ))}
        </View>
      ) : (
        SAMPLES.map((s) => (
          <View key={s.line.id} style={styles.sample}>
            <Text style={styles.label}>{s.label}</Text>
            <SampleLine initial={s.line} mode={mode} approach={approach} showMirror={mirror} onTapped={onTapped} />
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 16, paddingBottom: 160 },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { fontSize: 17, fontWeight: '700', color: color.ink },
  h1: { fontSize: 28, fontWeight: '800', color: color.ink, marginTop: 6 },
  sub: { fontSize: 14, lineHeight: 20, color: color.muted, marginTop: 6, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { minHeight: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#F7EBF1', justifyContent: 'center' },
  chipOn: { backgroundColor: color.ink },
  chipText: { fontSize: 14, fontWeight: '700', color: color.ink },
  chipTextOn: { color: '#fff' },
  note: { fontSize: 14, fontWeight: '700', color: color.pink, marginBottom: 10 },
  sample: { marginBottom: 18 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted, marginBottom: 6 },
  pair: { gap: 8, marginBottom: 8 },
  card: { backgroundColor: color.card, borderWidth: 2, borderColor: color.border, borderRadius: 20, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 },
  tag: { position: 'absolute', right: 8, top: 4, fontSize: 10, fontWeight: '800', color: color.faint },
  bLine: { flexDirection: 'row', flexWrap: 'wrap', minHeight: 64, paddingTop: 4 },
  bWord: { flexDirection: 'row' },
  bCell: { height: 60, justifyContent: 'center' },
  bText: { ...lyricFont, color: color.ink },
  bEnd: { paddingHorizontal: 6 },
  bEndText: { color: '#E0A9C0', fontWeight: '700' },
  bPill: { position: 'absolute', left: -3, top: 0, height: 21, paddingHorizontal: 7, borderRadius: 999, justifyContent: 'center', backgroundColor: color.pink },
  pillText: { fontSize: 13, lineHeight: 15, fontWeight: '800', color: '#fff' },
});
