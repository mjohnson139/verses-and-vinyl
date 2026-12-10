import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLUMN, color } from '../ui/theme';

interface Props {
  kept: number;
  total: number;
  /** The change showing now (1-based) while the review plays; null when it is not playing. */
  playingAt: number | null;
  bottom: number;
  onKeepAll: () => void;
  onSkipAll: () => void;
  onSkipPlay: () => void;
  onReplay: () => void;
  onDiscard: () => void;
  onApply: () => void;
}

/** The review's bar (prototype `reviewBarHTML`): how many changes are kept, the animation, Keep all, Skip all, Discard, Apply. */
export function ReviewBar({ kept, total, playingAt, bottom, onKeepAll, onSkipAll, onSkipPlay, onReplay, onDiscard, onApply }: Props) {
  const button = (label: string, testID: string, onPress: () => void, style: object, textStyle: object) => (
    <Pressable style={style} onPress={onPress} testID={testID} accessibilityRole="button">
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.bar, { paddingBottom: 12 + bottom }]} testID="helper-review-bar">
      <View style={styles.inner}>
        <View style={styles.top}>
          <View style={styles.info}>
            <Text style={styles.count} testID="helper-kept-count">
              {kept} of {total} kept
            </Text>
            <Text style={styles.hint} testID="helper-play-status">
              {playingAt !== null ? `Showing change ${Math.min(playingAt, total)} of ${total}…` : 'Tap a change to keep or skip it'}
            </Text>
          </View>
          {playingAt !== null ? (
            <Pressable style={styles.icon} onPress={onSkipPlay} testID="helper-skip-play" accessibilityRole="button" accessibilityLabel="Skip the animation">
              <Text style={styles.iconText}>⏭</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.icon} onPress={onReplay} testID="helper-replay" accessibilityRole="button" accessibilityLabel="Replay changes">
              <Text style={styles.iconText}>↺</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.buttons}>
          {button('Keep all', 'helper-keep-all', onKeepAll, styles.alt, styles.altText)}
          {button('Skip all', 'helper-skip-all', onSkipAll, styles.alt, styles.altText)}
          <View style={styles.grow} />
          {button('Discard', 'helper-discard', onDiscard, styles.ghost, styles.ghostText)}
          {button('Apply', 'helper-apply', onApply, styles.primary, styles.primaryText)}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: color.card, borderTopWidth: 2, borderTopColor: color.border, paddingTop: 12, paddingHorizontal: 16 },
  inner: { width: '100%', maxWidth: COLUMN, alignSelf: 'center', gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  info: { flex: 1 },
  count: { fontSize: 15, fontWeight: '800', color: color.ink },
  hint: { fontSize: 12, color: color.muted, marginTop: 2 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 20, color: color.ink },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  alt: { minHeight: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: color.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  altText: { fontSize: 14, fontWeight: '800', color: color.pinkDeep },
  ghost: { minHeight: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14, fontWeight: '800', color: color.ink },
  primary: { minHeight: 44, paddingHorizontal: 18, borderRadius: 14, backgroundColor: color.pink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 14, fontWeight: '800', color: color.onAccent },
});
