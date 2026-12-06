import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { spin } from './motion';

interface Props {
  size: number;
  /** The colour of the paper label in the middle. */
  label: string;
  /** Turns while true, like a record on a deck. Reduce Motion keeps it still. */
  spinning?: boolean;
  /** One full turn, in ms. */
  period?: number;
}

/** A vinyl record drawn with views: grooves, a shine and a paper label. The History sheet's record crate. */
export function Vinyl({ size, label, spinning = false, period = spin.record }: Props) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!spinning || reduced) {
      cancelAnimation(turn);
      return;
    }
    turn.set(turn.get() % 360);
    turn.set(withRepeat(withTiming(turn.get() + 360, { duration: period, easing: Easing.linear, reduceMotion: ReduceMotion.System }), -1, false));
    return () => cancelAnimation(turn);
  }, [spinning, reduced, period, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  const ring = (share: number) => ({ width: size * share, height: size * share, borderRadius: (size * share) / 2 });
  return (
    <Animated.View style={[styles.disc, ring(1), style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.groove, ring(0.86)]} />
      <View style={[styles.groove, ring(0.7)]} />
      <View style={[styles.groove, ring(0.56)]} />
      {/* A light arc that turns with the record, so the spin can be seen. */}
      <View style={[styles.shine, ring(0.94), { borderWidth: Math.max(2, size * 0.05) }]} />
      <View style={[styles.label, ring(0.38), { backgroundColor: label }]}>
        <View style={[styles.labelMark, { width: size * 0.16, height: Math.max(2, size * 0.035), top: size * 0.06 }]} />
        <View style={[styles.hole, ring(0.07)]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disc: { backgroundColor: '#17101D', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.22)' },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.07)' },
  shine: { position: 'absolute', borderColor: 'transparent', borderTopColor: 'rgba(255, 255, 255, 0.16)', borderRightColor: 'rgba(255, 255, 255, 0.05)' },
  label: { alignItems: 'center', justifyContent: 'center' },
  labelMark: { position: 'absolute', borderRadius: 2, backgroundColor: 'rgba(255, 255, 255, 0.55)' },
  hole: { backgroundColor: '#17101D' },
});
