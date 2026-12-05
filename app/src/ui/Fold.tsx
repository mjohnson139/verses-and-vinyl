import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

interface Props {
  folded: boolean;
  children: ReactNode;
}

/** About as long as the iPhone keyboard takes to come up, so the two move together. */
const DURATION = 250;

/**
 * Folds its children away to no height, and opens them again, with a short
 * slide and fade instead of a jump. Folded, the children stay mounted but are
 * taken out of the layout, so screen readers skip them and a field in them
 * keeps its state.
 */
export function Fold({ folded, children }: Props) {
  const [open] = useState(() => new Animated.Value(folded ? 0 : 1));
  // The children's own height, measured while they are open.
  const [height, setHeight] = useState<number | null>(null);
  // Whether the last fold or unfold has finished. A new one starts unfinished.
  const [target, setTarget] = useState(folded);
  const [done, setDone] = useState(true);
  if (target !== folded) {
    setTarget(folded);
    setDone(false);
  }

  useEffect(() => {
    const move = Animated.timing(open, {
      toValue: folded ? 0 : 1,
      duration: DURATION,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    });
    move.start(({ finished }) => finished && setDone(true));
    return () => move.stop();
  }, [folded, open]);

  const gone = folded && done;
  return (
    <Animated.View
      style={[
        styles.clip,
        { opacity: open },
        height !== null && { height: open.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) },
        gone && styles.gone,
      ]}
      pointerEvents={folded ? 'none' : 'auto'}
    >
      {/* Folded away on iOS and Android, the children lay out at no height: keep their open height. */}
      <View onLayout={(e) => e.nativeEvent.layout.height > 0 && setHeight(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  gone: { display: 'none' },
});
