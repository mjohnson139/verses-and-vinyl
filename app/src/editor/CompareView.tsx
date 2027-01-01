import type { ChordAnchor, Change, ID, Review, SectionKind } from '@verses-and-vinyl/domain';
import { chartText, keptCount } from '@verses-and-vinyl/domain';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLUMN, color } from '../ui/theme';
import { ChordLine } from './ChordLine';
import { FIELD_LABEL, fieldText } from './historySheet';

interface Props {
  review: Review;
  summary: string;
  onClose: () => void;
  /** Restore with the changes the songwriter kept. */
  onRestore: (kept: (index: number) => boolean) => void;
}

const KIND_BG: Record<SectionKind, [string, string]> = {
  verse: [color.verseBg, color.verseInk],
  chorus: [color.chorusBg, color.chorusInk],
  bridge: [color.bridgeBg, color.bridgeInk],
  intro: [color.otherBg, color.ink],
  outro: [color.otherBg, color.ink],
  custom: [color.otherBg, color.ink],
};
const NEW_BG = '#E4F6E8';
const OLD_BG = '#FFE9F0';
const GONE_INK = '#8A6A7A';

type Meta = Extract<Change, { type: 'meta' }>;

/** The compare view (prototype `reviewHTML` and `reviewBarHTML`, history source): every change at once, each kept or skipped. */
export function CompareView({ review, summary, onClose, onRestore }: Props) {
  const insets = useSafeAreaInsets();
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const kept = (i: number) => !off.has(i);
  const total = review.changes.length;
  const toggle = (i: number) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  const setAll = (keep: boolean) => setOff(keep ? new Set() : new Set(review.changes.map((_, i) => i)));

  const structureAt = review.changes.findIndex((c) => c.type === 'structure');
  const metas = review.changes.map((c, i) => [c, i] as const).filter((p): p is readonly [Meta, number] => p[0].type === 'meta');
  const baseOrder = review.base.arrangement.map((o) => o.sectionId);
  const shown: ID[] = [];
  for (const id of structureAt >= 0 ? review.proposal.arrangement : baseOrder) if (!shown.includes(id)) shown.push(id);
  const gone = structureAt >= 0 ? baseOrder.filter((id, i) => baseOrder.indexOf(id) === i && !review.proposal.arrangement.includes(id)) : [];

  // A plain function, not a component: a component made here would remount (and re-measure its lines) on every tap.
  const toggleRow = (i: number, children: ReactNode, testID = 'change-toggle') => (
    <Pressable
      key={i}
      style={[styles.change, !kept(i) && styles.skipped]}
      onPress={() => toggle(i)}
      testID={testID}
      accessibilityRole="switch"
      accessibilityState={{ checked: kept(i) }}
      accessibilityLabel={kept(i) ? 'Kept. Tap to skip this change' : 'Skipped. Tap to keep this change'}
    >
      <View style={styles.changeBody}>{children}</View>
      <View style={[styles.mark, kept(i) ? styles.markOn : styles.markOff]}>
        <Text style={[styles.markText, kept(i) && styles.markTextOn]}>{kept(i) ? '✓' : '✕'}</Text>
      </View>
    </Pressable>
  );

  const line = (l: { text: string; chords: ChordAnchor[] }, tone: 'same' | 'old' | 'new') => (
    <View style={[styles.line, tone === 'new' ? styles.newLine : tone === 'old' ? styles.oldLine : null]}>
      <ChordLine mode="chords" text={l.text} chords={l.chords} />
      {tone === 'old' ? <View style={styles.strike} pointerEvents="none" /> : null}
    </View>
  );
  const tag = (kind: SectionKind, name: string, extra?: ReactNode) => (
    <View style={styles.sechd}>
      <Text style={[styles.stag, { backgroundColor: KIND_BG[kind][0], color: KIND_BG[kind][1] }]}>{name}</Text>
      {extra}
    </View>
  );
  const chartChange = (c: Extract<Change, { type: 'chart' }>) => (
    <>
      <Text style={styles.label}>Bars and playing note</Text>
      <Text style={[styles.value, styles.oldLine, styles.oldText]}>{chartText(c.from) || 'not set'}</Text>
      <Text style={[styles.value, styles.newLine]}>{chartText(c.to) || 'not set'}</Text>
    </>
  );
  const sectionKind = (id: ID): SectionKind => review.base.sections[id]?.kind ?? review.proposal.sections.find((p) => p.id === id)?.kind ?? 'verse';

  return (
    <Modal visible animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={[styles.page, { paddingTop: insets.top }]} testID="compare">
        <ScrollView contentContainerStyle={styles.inner} style={styles.scroll}>
          <View style={styles.column}>
            <Text style={styles.title} accessibilityRole="header">
              Compare with an earlier version
            </Text>
            <Text style={styles.summary}>{summary}</Text>
            <View style={styles.allRow}>
              <Pressable style={styles.alt} onPress={() => setAll(true)} testID="keep-all" accessibilityRole="button">
                <Text style={styles.altText}>Keep all</Text>
              </Pressable>
              <Pressable style={styles.alt} onPress={() => setAll(false)} testID="skip-all" accessibilityRole="button">
                <Text style={styles.altText}>Skip all</Text>
              </Pressable>
            </View>

            {metas.length || structureAt >= 0 ? (
              <View style={styles.sec}>
                <View style={styles.sechd}>
                  <Text style={[styles.stag, { backgroundColor: color.otherBg, color: color.ink }]}>Song details</Text>
                </View>
                <View style={styles.card}>
                  {metas.map(([c, i]) => (
                    toggleRow(
                      i,
                      <>
                      <Text style={styles.label}>{FIELD_LABEL[c.field]}</Text>
                      <Text style={[styles.value, styles.oldLine, styles.oldText]}>{fieldText(c, 'from')}</Text>
                      <Text style={[styles.value, styles.newLine]}>{fieldText(c, 'to')}</Text>
                      </>,
                    )
                  ))}
                  {structureAt >= 0 ? (
                    toggleRow(
                      structureAt,
                      <>
                      <Text style={styles.label}>Song order</Text>
                      <Text style={[styles.value, styles.oldLine, styles.oldText]}>{(review.changes[structureAt] as Extract<Change, { type: 'structure' }>).from.join(' → ')}</Text>
                      <Text style={[styles.value, styles.newLine]}>{(review.changes[structureAt] as Extract<Change, { type: 'structure' }>).to.join(' → ')}</Text>
                      </>,
                    )
                  ) : null}
                </View>
              </View>
            ) : null}

            {shown.map((id) => {
              const base = review.base.sections[id];
              if (!base) {
                const ps = review.proposal.sections.find((p) => p.id === id);
                if (!ps) return null;
                return (
                  <View key={id} style={[styles.sec, structureAt >= 0 && !kept(structureAt) && styles.skipped]}>
                    {tag(ps.kind, ps.name, <Text style={styles.newTag}>New</Text>)}
                    <View style={styles.card}>{ps.lines.map((l, k) => <View key={k}>{line(l, 'new')}</View>)}</View>
                  </View>
                );
              }
              const chart = review.changes.findIndex((c) => c.type === 'chart' && c.sectionId === id);
              const rename = review.changes.findIndex((c) => c.type === 'rename' && c.sectionId === id);
              const items = review.merged[id] ?? base.lines.map((l) => ({ kind: 'same' as const, from: l }));
              return (
                <View key={id} style={styles.sec}>
                  {rename >= 0 ? (
                    toggleRow(
                      rename,
                      <>
                      <Text style={[styles.stag, { backgroundColor: KIND_BG[base.kind][0], color: KIND_BG[base.kind][1], opacity: 0.6 }]}>{base.name}</Text>
                      <Text style={[styles.stag, { backgroundColor: KIND_BG[base.kind][0], color: KIND_BG[base.kind][1], marginTop: 6 }]}>
                        {(review.changes[rename] as Extract<Change, { type: 'rename' }>).to}
                      </Text>
                      </>,
                    )
                  ) : (
                    tag(base.kind, base.name)
                  )}
                  <View style={styles.card}>
                    {chart >= 0 ? toggleRow(chart, chartChange(review.changes[chart] as Extract<Change, { type: 'chart' }>)) : null}
                    {items.map((it, k) => {
                      if (it.kind === 'same') return <View key={k}>{line(it.from, 'same')}</View>;
                      return (
                        toggleRow(
                          it.change,
                          <>
                          {it.kind !== 'add' ? line(it.from, 'old') : null}
                          {it.kind !== 'del' ? line(it.to, 'new') : null}
                          </>,
                        )
                      );
                    })}
                  </View>
                </View>
              );
            })}

            {gone.map((id) => {
              const bs = review.base.sections[id];
              if (!bs) return null;
              return (
                <View key={id} style={[styles.sec, !kept(structureAt) && styles.skipped]}>
                  {tag(sectionKind(id), bs.name, <Text style={[styles.newTag, styles.goneTag]}>Removed</Text>)}
                  <View style={styles.card}>{bs.lines.map((l) => <View key={l.id}>{line(l, 'old')}</View>)}</View>
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
          <View style={styles.barInner}>
            <View style={styles.info}>
              <Text style={styles.count} testID="kept-count">
                {keptCount(review, kept)} of {total} kept
              </Text>
              <Text style={styles.hint}>Tap a change to keep or skip it</Text>
            </View>
            <Pressable style={styles.ghost} onPress={onClose} testID="compare-close" accessibilityRole="button">
              <Text style={styles.ghostText}>Close</Text>
            </Pressable>
            <Pressable style={styles.primary} onPress={() => onRestore(kept)} testID="compare-restore" accessibilityRole="button">
              <Text style={styles.primaryText}>Restore</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  scroll: { flex: 1 },
  inner: { padding: 16, paddingBottom: 32 },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: color.ink },
  summary: { fontSize: 14, lineHeight: 20, color: color.muted, marginTop: 4 },
  allRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 8 },
  alt: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: color.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  altText: { fontSize: 14, fontWeight: '800', color: color.pinkDeep },
  sec: { marginTop: 18 },
  sechd: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, marginLeft: 2 },
  stag: { alignSelf: 'flex-start', fontSize: 14, fontWeight: '800', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, overflow: 'hidden' },
  newTag: { fontSize: 12, fontWeight: '800', color: '#1F6B38', backgroundColor: NEW_BG, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  goneTag: { color: color.danger, backgroundColor: OLD_BG },
  card: { backgroundColor: color.card, borderWidth: 2, borderColor: color.border, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  changeBody: { flex: 1, gap: 4 },
  skipped: { opacity: 0.45 },
  mark: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  markOn: { backgroundColor: color.pink, borderColor: color.pink },
  markOff: { backgroundColor: color.card, borderColor: color.border },
  markText: { fontSize: 18, fontWeight: '800', color: color.muted },
  markTextOn: { color: '#FFFFFF' },
  label: { fontSize: 12, fontWeight: '800', color: color.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  value: { fontSize: 16, color: color.ink, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  line: { borderRadius: 12, paddingHorizontal: 8, position: 'relative' },
  oldLine: { backgroundColor: OLD_BG, opacity: 0.8 },
  newLine: { backgroundColor: NEW_BG },
  oldText: { color: GONE_INK, textDecorationLine: 'line-through' },
  // Old lines are faded; the strike runs through the middle of the text.
  strike: { position: 'absolute', left: 8, right: 8, bottom: 14, height: 2, backgroundColor: GONE_INK, opacity: 0.6 },
  bar: { backgroundColor: color.card, borderTopWidth: 2, borderTopColor: color.border, paddingTop: 12, paddingHorizontal: 16 },
  barInner: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  info: { flex: 1 },
  count: { fontSize: 15, fontWeight: '800', color: color.ink },
  hint: { fontSize: 12, color: color.muted, marginTop: 2 },
  ghost: { minHeight: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14, fontWeight: '800', color: color.ink },
  primary: { minHeight: 44, paddingHorizontal: 18, borderRadius: 14, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
