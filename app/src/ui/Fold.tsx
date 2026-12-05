import type { ReactNode } from 'react';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface Props {
  /** 0 open, 1 folded. Written on the UI thread (the keyboard, a sheet) or animated by the screen. */
  amount: SharedValue<number>;
  children: ReactNode;
}

/** Opacity is gone by this share of the fold, so the text never squashes visibly. */
const FADE_END = 0.6;
const SLIDE = 8;

/** 0 open, 1 mostly folded (no touches), 2 folded all the way (hidden from screen readers). */
const stage = (amount: number) => {
  'worklet';
  return amount >= 1 ? 2 : amount > 0.5 ? 1 : 0;
};

/**
 * Folds its children away (a smaller header while the keyboard or a sheet is
 * up). Children stay mounted: unmounting would autofocus the title again on a
 * new song. Height, fade and slide run on the UI thread from `amount`; React
 * only hears when it passes the thresholds that decide touches and visibility.
 */
export function Fold({ amount, children }: Props) {
  // The children's open height, kept from the last layout that had one: folded away they lay out at no height.
  const open = useSharedValue(0);
  const [level, setLevel] = useState(() => stage(amount.get()));
  useAnimatedReaction(
    () => stage(amount.get()),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setLevel, next);
    },
  );

  const style = useAnimatedStyle(() => {
    const a = amount.get();
    const look = { opacity: 1 - Math.min(1, a / FADE_END), transform: [{ translateY: -SLIDE * a }] };
    const h = open.get();
    // No height until the open height is known, so the first frame lays out naturally.
    return h > 0 ? { ...look, height: h * (1 - a) } : look;
  });

  return (
    <Animated.View style={[styles.clip, style, level === 2 && styles.gone]} pointerEvents={level >= 1 ? 'none' : 'auto'}>
      <View onLayout={(e) => e.nativeEvent.layout.height > 0 && open.set(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  gone: { display: 'none' },
});
