import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { color } from '../ui/theme';
import { TOOL_COPY } from './songTools';
import type { ToolName, ToolResults } from './songTools';
import type { useHelperTools } from './useHelperTools';

type Tools = ReturnType<typeof useHelperTools>;

const List = ({ title, items, testID }: { title: string; items: string[]; testID: string }) => (
  <View style={styles.card} testID={testID}>
    <Text style={styles.cardTitle}>{title}</Text>
    {items.map((s, i) => (
      <Text key={i} style={styles.body}>
        {'• ' + s}
      </Text>
    ))}
  </View>
);

function Rhymes({ r, busy, onWord }: { r: ToolResults['rhymes']; busy: boolean; onWord: (w: string) => void }) {
  const group = (title: string, list: string[]) =>
    list.length ? (
      <View key={title}>
        <Text style={styles.label}>{title}</Text>
        <View style={styles.chips}>
          {list.map((w) => (
            <Pressable key={w} style={[styles.chip, busy && styles.off]} disabled={busy} onPress={() => onWord(w)} accessibilityRole="button" accessibilityLabel={`Rhymes with ${w}`} testID="helper-rhyme-word">
              <Text style={styles.chipText}>{w}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    ) : null;
  return (
    <View style={styles.out} testID="helper-result-rhymes">
      {group(`Rhymes with “${r.word}”`, r.perfect)}
      {group('Almost rhymes', r.near)}
      {group('Same feeling', r.related)}
    </View>
  );
}

function Result({ tool, tools }: { tool: ToolName; tools: Tools }) {
  const res = tools.results[tool];
  if (!res) return null;
  if (tool === 'feedback') {
    const r = res as ToolResults['feedback'];
    return (
      <View style={styles.out} testID="helper-result-feedback">
        <List title="What's working" items={r.strengths} testID="helper-strengths" />
        <List title="Think about" items={r.questions} testID="helper-questions" />
        {r.tip ? (
          <View style={styles.card} testID="helper-tip">
            <Text style={styles.cardTitle}>Try this</Text>
            <Text style={styles.body}>{r.tip}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  if (tool === 'rhymes') return <Rhymes r={res as ToolResults['rhymes']} busy={!!tools.busy} onWord={(w) => { tools.setWord(w); void tools.run('rhymes', w); }} />;
  if (tool === 'lines') {
    const r = res as ToolResults['lines'];
    return (
      <View style={styles.out} testID="helper-result-lines">
        {r.rows.map((s, i) => (
          <View key={i}>
            <Text style={styles.label}>{s.name}</Text>
            {s.items.map((it, j) => (
              <View key={j} style={styles.lrow} testID="helper-line-row">
                <Text style={[styles.syl, it.note ? styles.warn : null]} accessibilityLabel={`${it.syl} syllables`}>
                  {it.syl}
                </Text>
                <View style={styles.lt}>
                  <Text style={styles.body}>{it.text}</Text>
                  {it.note ? <Text style={styles.note}>{it.note}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }
  const r = res as ToolResults['chords'];
  if (r.lineId !== tools.chosen?.lineId) return null;
  return (
    <View style={styles.out} testID="helper-result-chords">
      {r.key ? <Text style={styles.hint}>{`Sounds like ${r.key}`}</Text> : null}
      {r.ideas.map((x, i) => (
        <View key={i} style={styles.card}>
          <View style={styles.chips}>
            {x.chords.map((c) => (
              <Text key={c} style={styles.cpi}>
                {c}
              </Text>
            ))}
          </View>
          <Text style={styles.body}>{x.feel}</Text>
        </View>
      ))}
    </View>
  );
}

/** One tool's input, run button and result (prototype `helperHTML`). Tools only read the song. */
export function HelperToolPanel({ tool, tools }: { tool: ToolName; tools: Tools }) {
  const busy = tools.busy === tool;
  const intro = { feedback: TOOL_COPY.feedbackIntro, rhymes: TOOL_COPY.rhymesIntro, lines: TOOL_COPY.linesIntro, chords: TOOL_COPY.chordsIntro }[tool];
  const chords = tools.results.chords;
  const hasResult = tool === 'chords' ? !!chords && chords.lineId === tools.chosen?.lineId : !!tools.results[tool];
  const label = busy ? TOOL_COPY.thinking : hasResult ? TOOL_COPY.again : TOOL_COPY.runLabel[tool];
  return (
    <View style={styles.panel} testID={`helper-tool-${tool}`}>
      <Text style={styles.hint}>{intro}</Text>
      {tool === 'rhymes' ? (
        <View style={styles.field}>
          <TextInput
            testID="helper-rhyme-input"
            style={styles.input}
            value={tools.word}
            onChangeText={tools.setWord}
            onSubmitEditing={() => void tools.run('rhymes')}
            placeholder="Type a word"
            placeholderTextColor={color.faint}
            // A reused native view can keep another input's line height and draw the hint low (see ui/TextField.tsx).
            lineBreakModeIOS="tail"
            accessibilityLabel="Word to rhyme"
            autoComplete="off"
            autoCapitalize="none"
            returnKeyType="search"
          />
        </View>
      ) : null}
      {tool === 'chords' && tools.chosen ? (
        <View style={styles.lsel}>
          <Pressable style={[styles.ib, !tools.canPrev && styles.off]} disabled={!tools.canPrev} onPress={() => tools.moveLine(-1)} accessibilityRole="button" accessibilityLabel="Previous line" testID="helper-line-prev">
            <Text style={styles.ibText}>‹</Text>
          </Pressable>
          <Text style={styles.lselText} testID="helper-line-chosen" numberOfLines={2}>
            {tools.chosen.text}
          </Text>
          <Pressable style={[styles.ib, !tools.canNext && styles.off]} disabled={!tools.canNext} onPress={() => tools.moveLine(1)} accessibilityRole="button" accessibilityLabel="Next line" testID="helper-line-next">
            <Text style={styles.ibText}>›</Text>
          </Pressable>
        </View>
      ) : null}
      <Pressable style={({ pressed }) => [styles.run, busy && styles.off, pressed && styles.pressed]} disabled={!!tools.busy} onPress={() => void tools.run(tool)} accessibilityRole="button" accessibilityState={{ disabled: !!tools.busy, busy }} testID={`helper-run-${tool}`}>
        {busy ? <ActivityIndicator size="small" color={color.onAccent} /> : null}
        <Text style={styles.runText}>{label}</Text>
      </Pressable>
      {tools.error?.tool === tool ? (
        <Text style={styles.error} testID="helper-error" accessibilityRole="alert">
          {tools.error.message}
        </Text>
      ) : null}
      <View accessibilityLiveRegion="polite">
        <Result tool={tool} tools={tools} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, paddingVertical: 8 },
  hint: { fontSize: 15, lineHeight: 21, color: color.muted },
  field: { minHeight: 48, borderRadius: 14, borderWidth: 2, borderColor: color.border, backgroundColor: color.card, justifyContent: 'center', paddingHorizontal: 12 },
  input: { fontSize: 16, color: color.ink, paddingVertical: 8 },
  run: { minHeight: 48, borderRadius: 14, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  runText: { fontSize: 15, fontWeight: '800', color: color.onAccent },
  off: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
  error: { fontSize: 14, lineHeight: 20, color: color.danger, fontWeight: '700' },
  out: { gap: 12 },
  card: { gap: 6, padding: 12, borderRadius: 16, borderWidth: 2, borderColor: color.border, backgroundColor: color.card },
  cardTitle: { fontSize: 13, fontWeight: '800', color: color.ink },
  body: { fontSize: 15, lineHeight: 21, color: color.ink },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted, marginBottom: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '700', color: color.ink },
  lrow: { flexDirection: 'row', gap: 10, paddingVertical: 4, alignItems: 'flex-start' },
  syl: { minWidth: 32, textAlign: 'center', fontSize: 14, fontWeight: '800', color: color.ink, backgroundColor: color.chip, borderRadius: 10, paddingVertical: 4, overflow: 'hidden' },
  warn: { backgroundColor: color.highlight, color: color.chorusInk },
  lt: { flex: 1 },
  note: { fontSize: 13, lineHeight: 18, color: color.muted },
  lsel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lselText: { flex: 1, fontSize: 16, color: color.ink, fontWeight: '700' },
  ib: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.chip, alignItems: 'center', justifyContent: 'center' },
  ibText: { fontSize: 22, fontWeight: '800', color: color.ink },
  cpi: { fontSize: 15, fontWeight: '800', color: color.ink, backgroundColor: color.chip, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 10, overflow: 'hidden' },
});
