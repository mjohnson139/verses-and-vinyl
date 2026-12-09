import { StyleSheet, View } from 'react-native';
import { color } from './theme';

interface Props {
  size: number;
  /** The colour of the paper label in the middle. */
  label: string;
}

/**
 * A small vinyl record drawn with views: an ink disc, one groove, a light arc and a paper label (#89, the demo's
 * "Native" History). It never turns on its own; the History sheet turns it once when a version is saved.
 */
export function Vinyl({ size, label }: Props) {
  const ring = (share: number) => ({ width: size * share, height: size * share, borderRadius: (size * share) / 2 });
  return (
    <View style={[styles.disc, ring(1)]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.groove, ring(0.72)]} />
      {/* A light arc at the top right, so a turn can be seen. */}
      <View style={[styles.shine, ring(0.82), { borderWidth: Math.max(1, size * 0.04) }]} />
      <View style={[styles.label, ring(0.38), { backgroundColor: label }]}>
        <View style={[styles.hole, ring(0.1)]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { backgroundColor: color.record, alignItems: 'center', justifyContent: 'center' },
  groove: { position: 'absolute', borderWidth: 1, borderColor: color.recordGroove },
  shine: { position: 'absolute', borderColor: 'transparent', borderTopColor: color.recordShine, transform: [{ rotate: '25deg' }] },
  label: { alignItems: 'center', justifyContent: 'center' },
  hole: { backgroundColor: color.page },
});
