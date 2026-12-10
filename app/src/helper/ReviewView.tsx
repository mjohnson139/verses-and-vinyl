import type { ChordAnchor, SectionKind, Song, songHelper } from '@verses-and-vinyl/domain';
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChordLine } from '../editor/ChordLine';
import { SECTION_TAG } from '../editor/sectionTag';
import { color } from '../ui/theme';
import { META_LABEL, blockChangeIds, metaText, phaseOf, reviewBlocks } from './reviewPlay';
import type { Block, Play, Phase } from './reviewPlay';

const NEW_BG = '#E4F6E8';
const OLD_BG = '#FFE9F0';
const GONE_INK = '#8A6A7A';

interface Props {
  base: Song;
  review: songHelper.Review;
  /** Ids of the changes the songwriter skipped. */
  off: ReadonlySet<string>;
  play: Play;
  onToggle: (changeId: string) => void;
  /** The top of the block that is playing, in this view's own coordinates, so the song can scroll to it. */
  onReveal: (y: number) => void;
}

/**
 * The review, drawn where the song is (prototype `reviewHTML`): the song with every change marked, shown one at a
 * time while it plays. Each change has a switch to keep or skip it.
 */
export function ReviewView({ base, review, off, play, onToggle, onReveal }: Props) {
  const blocks = useMemo(() => reviewBlocks(base, review), [base, review]);
  const indexOf = useMemo(() => new Map(review.changes.map((c, i) => [c.id, i])), [review]);
  const phase = (id: string): Phase => phaseOf(play, indexOf.get(id) ?? 0);
  useEffect(() => {
    const n = review.changes.length;
    AccessibilityInfo.announceForAccessibility(`The helper made ${n} ${n === 1 ? 'change' : 'changes'}. Review them.`);
  }, [review]);
  const tops = useRef(new Map<string, number>());

  // Bring the block that now plays into view.
  const live = play.playing ? review.changes[play.shown - 1]?.id : undefined;
  const liveKey = live ? blocks.find((b) => blockChangeIds(b).includes(live))?.key : undefined;
  useEffect(() => {
    const y = liveKey ? tops.current.get(liveKey) : undefined;
    if (y !== undefined) onReveal(y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKey]);

  const row = (id: string, what: string, children: ReactNode) => {
    const p = phase(id);
    const kept = !off.has(id);
    return (
      <Pressable
        key={id}
        style={[styles.change, p === 'pending' && styles.pending, p === 'live' && styles.live, !kept && styles.skipped]}
        onPress={() => onToggle(id)}
        testID="helper-change"
        accessibilityRole="switch"
        accessibilityState={{ checked: kept }}
        accessibilityLabel={`${what}. ${kept ? 'Kept. Double tap to skip.' : 'Skipped. Double tap to keep.'}`}
      >
        <View style={styles.changeBody}>{children}</View>
        <View style={[styles.mark, kept ? styles.markOn : styles.markOff]}>
          <Text style={[styles.markText, kept && styles.markTextOn]}>{kept ? '✓' : '✕'}</Text>
        </View>
      </Pressable>
    );
  };
  const line = (l: { text: string; chords: ChordAnchor[] }, tone: 'same' | 'old' | 'new') => (
    <View style={[styles.line, tone === 'new' ? styles.newLine : tone === 'old' ? styles.oldLine : null]}>
      <ChordLine mode="chords" text={l.text} chords={l.chords} />
    </View>
  );
  const tag = (kind: SectionKind, name: string, extra?: ReactNode) => (
    <View style={styles.sechd}>
      <Text style={[styles.stag, { backgroundColor: SECTION_TAG[kind][0], color: SECTION_TAG[kind][1] }]}>{name}</Text>
      {extra}
    </View>
  );

  const blockBody = (b: Block): ReactNode => {
    if (b.type === 'details') {
      return (
        <>
          <View style={styles.sechd}>
            <Text style={[styles.stag, { backgroundColor: color.otherBg, color: color.ink }]}>Song details</Text>
          </View>
          <View style={styles.card}>
            {b.metas.map((m) =>
              row(
                m.id,
                `Change ${META_LABEL[m.field]} from ${metaText(m.field, m.from)} to ${metaText(m.field, m.to)}`,
                <>
                  <Text style={styles.label}>{META_LABEL[m.field]}</Text>
                  <Text style={[styles.value, styles.oldLine, styles.oldText]}>{metaText(m.field, m.from)}</Text>
                  <Text style={[styles.value, styles.newLine]}>{metaText(m.field, m.to)}</Text>
                </>,
              ),
            )}
            {b.structure
              ? row(
                  b.structure.id,
                  `Change song order from ${b.structure.from.join(', ') || 'empty'} to ${b.structure.to.join(', ') || 'empty'}`,
                  <>
                    <Text style={styles.label}>Song order</Text>
                    <Text style={[styles.value, styles.oldLine, styles.oldText]}>{b.structure.from.join(' → ') || 'empty'}</Text>
                    <Text style={[styles.value, styles.newLine]}>{b.structure.to.join(' → ') || 'empty'}</Text>
                  </>,
                )
              : null}
          </View>
        </>
      );
    }
    if (b.type === 'new' || b.type === 'gone') {
      const isNew = b.type === 'new';
      return (
        <>
          {tag(b.kind, b.name, <Text style={[styles.newTag, !isNew && styles.goneTag]}>{isNew ? 'New' : 'Removed'}</Text>)}
          {row(
            b.change.id,
            `${isNew ? 'Add' : 'Remove'} section ${b.name}: ${b.lines.map((l) => l.text).join(' / ') || 'empty'}`,
            <>{b.lines.map((l, i) => <View key={i}>{line(l, isNew ? 'new' : 'old')}</View>)}</>,
          )}
        </>
      );
    }
    return (
      <>
        {b.rename ? (
          row(
            b.rename.id,
            `Rename section ${b.name} to ${b.rename.to}`,
            <>
              <Text style={[styles.stag, { backgroundColor: SECTION_TAG[b.kind][0], color: SECTION_TAG[b.kind][1], opacity: 0.6 }]}>{b.name}</Text>
              <Text style={[styles.stag, { backgroundColor: SECTION_TAG[b.kind][0], color: SECTION_TAG[b.kind][1], marginTop: 6 }]}>{b.rename.to}</Text>
            </>,
          )
        ) : (
          tag(b.kind, b.name)
        )}
        <View style={styles.card}>
          {b.lines.map((it, i) => {
            if (it.kind === 'same') return <View key={i}>{line(it.from, 'same')}</View>;
            const what =
              it.kind === 'add' ? `Add line: ${it.to.text}` : it.kind === 'del' ? `Delete line: ${it.from.text}` : `Change line from ${it.from.text} to ${it.to.text}`;
            return row(
              it.changeId,
              what,
              <>
                {it.kind !== 'add' ? line(it.from, 'old') : null}
                {it.kind !== 'del' ? line(it.to, 'new') : null}
              </>,
            );
          })}
        </View>
      </>
    );
  };

  return (
    <View testID="helper-review">
      {blocks.map((b) => (
        <View key={b.key} style={styles.sec} onLayout={(e) => tops.current.set(b.key, e.nativeEvent.layout.y)}>
          {blockBody(b)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, marginLeft: 2 },
  stag: { alignSelf: 'flex-start', fontSize: 14, fontWeight: '800', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, overflow: 'hidden' },
  newTag: { fontSize: 12, fontWeight: '800', color: '#1F6B38', backgroundColor: NEW_BG, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  goneTag: { color: color.danger, backgroundColor: OLD_BG },
  card: { backgroundColor: color.card, borderWidth: 2, borderColor: color.border, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderRadius: 14 },
  changeBody: { flex: 1, gap: 4 },
  pending: { opacity: 0.25 },
  live: { backgroundColor: color.highlight },
  skipped: { opacity: 0.45 },
  mark: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  markOn: { backgroundColor: color.pink, borderColor: color.pink },
  markOff: { backgroundColor: color.card, borderColor: color.border },
  markText: { fontSize: 18, fontWeight: '800', color: color.muted },
  markTextOn: { color: color.onAccent },
  label: { fontSize: 12, fontWeight: '800', color: color.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  value: { fontSize: 16, color: color.ink, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, overflow: 'hidden' },
  line: { borderRadius: 12, paddingHorizontal: 8 },
  oldLine: { backgroundColor: OLD_BG, opacity: 0.8 },
  newLine: { backgroundColor: NEW_BG },
  oldText: { color: GONE_INK, textDecorationLine: 'line-through' },
});
