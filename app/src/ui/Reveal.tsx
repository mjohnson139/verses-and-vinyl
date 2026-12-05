import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { timing } from './motion';

interface Props {
  open: boolean;
  children: ReactNode;
}

/**
 * Opens and closes its children with a height that runs on the UI thread, so
 * whatever lies below moves with it every frame. The content lies in an
 * absolutely positioned view, so its layout is always its true height; until
 * that is measured the height stays 0. It keeps the last children while
 * closing and renders nothing once closed.
 */
export function Reveal({ open, children }: Props) {
  const [kept, setKept] = useState(children);
  const [mounted, setMounted] = useState(open);
  if (open && kept !== children) setKept(children);
  if (open && !mounted) setMounted(true);

  const contentHeight = useSharedValue(0);
  const progress = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    if (open) progress.set(withTiming(1, timing.base));
    else progress.set(withTiming(0, timing.base, (finished) => finished && scheduleOnRN(setMounted, false)));
  }, [open, progress]);

  const style = useAnimatedStyle(() => ({ height: contentHeight.get() * progress.get(), opacity: progress.get() }));

  if (!mounted) return null;
  return (
    <Animated.View style={[styles.clip, style]} pointerEvents={open ? 'auto' : 'none'}>
      <View style={styles.content} onLayout={(e) => contentHeight.set(e.nativeEvent.layout.height)}>
        {kept}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  content: { position: 'absolute', top: 0, left: 0, right: 0 },
});
