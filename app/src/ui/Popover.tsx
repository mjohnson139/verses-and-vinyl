import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { spring, timing } from './motion';
import { POPOVER, placePopover } from './popoverLayout';
import type { Placement, Rect } from './popoverLayout';

interface Props {
  /** What it points at, in window coordinates (`measureInWindow`), or null when closed. */
  anchor: Rect | null;
  /** Android back. The parent then sets `anchor` null. */
  onClose: () => void;
  /** The popover's own look (colour). Its arrow takes the same background. */
  background: string;
  testID?: string;
  accessibilityLabel?: string;
  /** Scroll props for the content, when it is taller than the room on its side. */
  keyboardShouldPersistTaps?: 'always' | 'handled' | 'never';
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** How small it starts, as it grows out of its arrow. */
const START_SCALE = 0.55;
/** A move to a new side starts it from here, so it seems to hop across. */
const HOP_SCALE = 0.8;
const ARROW = POPOVER.arrow * Math.SQRT2;

/**
 * A floating panel with an arrow that points at its anchor. No scrim: taps
 * outside it go to the page, so the parent decides what closes it. It grows
 * out of its arrow on a soft spring, glides when the anchor moves on the same
 * side, and fades as it shrinks when it closes. It stays mounted while it
 * closes, with the last anchor; the parent keeps passing the last content for
 * the exit. Draw it last, over the whole screen it belongs to.
 */
export function Popover({ anchor, onClose, background, testID, accessibilityLabel, keyboardShouldPersistTaps, style, children }: Props) {
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const container = useRef<ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<Rect | null>(null);
  const open = anchor !== null;
  const [shown, setShown] = useState(open);
  const [kept, setKept] = useState(anchor);
  if (open && !shown) setShown(true);
  if (anchor && anchor !== kept) setKept(anchor);
  const [measured, setMeasured] = useState(false);
  const naturalHeight = useRef(0);
  const [placement, setPlacement] = useState<Placement | null>(null);
  // Closed again before it was ever placed: nothing to animate.
  if (!open && shown && !placement) {
    setShown(false);
    setMeasured(false);
  }

  const progress = useSharedValue(0);
  const left = useSharedValue(0);
  const edge = useSharedValue(0);
  const arrowX = useSharedValue(0);
  const boxHeight = useSharedValue(0);
  const placedSide = useRef<Placement['side'] | null>(null);

  const hide = () => {
    setShown(false);
    setMeasured(false);
    setPlacement(null);
    placedSide.current = null;
  };

  // Placed when it opens, once its content is measured, and again when the anchor moves. Not when the content
  // grows (Build your own): it keeps its side, and grows away from its arrow.
  useLayoutEffect(() => {
    if (!kept || !frame || !measured || !shown) return;
    const local = { x: kept.x - frame.x, y: kept.y - frame.y, width: kept.width, height: kept.height };
    const safe = { top: Math.max(0, insets.top - frame.y), bottom: Math.max(0, insets.bottom - (window.height - frame.y - frame.height)) };
    setPlacement(placePopover(local, frame, safe, naturalHeight.current));
  }, [kept, frame, measured, shown, insets.top, insets.bottom, window.height]);

  useEffect(() => {
    if (!placement) return;
    const first = placedSide.current === null;
    if (first || placedSide.current !== placement.side) {
      left.set(placement.left);
      edge.set(placement.edge);
      arrowX.set(placement.arrowX);
      if (!first && !reduced) {
        progress.set(HOP_SCALE);
        progress.set(withSpring(1, spring.popover));
      }
    } else {
      left.set(withSpring(placement.left, spring.glide));
      edge.set(withSpring(placement.edge, spring.glide));
      arrowX.set(withSpring(placement.arrowX, spring.glide));
    }
    placedSide.current = placement.side;
    // The shared values are stable; `reduced` is read at the time of the move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placement]);

  const placed = placement !== null;
  useEffect(() => {
    if (!placed) return;
    if (open) progress.set(reduced ? withTiming(1, timing.quick) : withSpring(1, spring.popover));
    else progress.set(withTiming(0, timing.quick, (finished) => (finished ? scheduleOnRN(hide) : undefined)));
    // `hide` and the shared values are stable for a mounted popover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, placed, reduced]);

  // Android back closes it.
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  const side = placement?.side ?? 'below';
  const width = placement?.width ?? Math.min(POPOVER.maxWidth, (frame?.width ?? window.width) - 2 * POPOVER.margin);
  const boxStyle = useAnimatedStyle(() => {
    const p = progress.get();
    // Grows out of the arrow's tip: scale about that point, not the middle.
    const s = reduced ? 1 : START_SCALE + (1 - START_SCALE) * p;
    const h = boxHeight.get();
    const dx = (arrowX.get() - width / 2) * (1 - s);
    const dy = ((side === 'below' ? -POPOVER.arrow : h + POPOVER.arrow) - h / 2) * (1 - s);
    return {
      opacity: Math.min(1, Math.max(0, p)),
      left: left.get(),
      // Always `top`, never `bottom`: Reanimated leaves a style key it stops returning in place, so a popover that
      // moved from below one letter to above another kept its old `top` too and was squeezed between the two.
      // Above, its bottom edge sits on the arrow: its top is the edge less its height (measured, so it follows).
      top: side === 'below' ? edge.get() : edge.get() - h,
      transform: [{ translateX: dx }, { translateY: dy }, { scale: s }],
    };
  });
  const arrowStyle = useAnimatedStyle(() => ({ left: arrowX.get() - ARROW / 2 }));

  return (
    <View
      ref={container}
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={() => container.current?.measureInWindow((x, y, w, h) => setFrame({ x, y, width: w, height: h }))}
    >
      {shown && frame ? (
        <Animated.View
          style={[styles.wrap, { width }, boxStyle]}
          pointerEvents={open && placed ? 'box-none' : 'none'}
          onLayout={(e) => boxHeight.set(e.nativeEvent.layout.height)}
        >
          <Animated.View style={[styles.arrow, side === 'below' ? styles.arrowTop : styles.arrowBottom, { backgroundColor: background }, arrowStyle]} />
          <View style={[styles.box, { backgroundColor: background, maxHeight: placement?.maxHeight }, style]} testID={testID} accessibilityLabel={accessibilityLabel} accessibilityViewIsModal={open}>
            <ScrollView bounces={false} keyboardShouldPersistTaps={keyboardShouldPersistTaps} style={styles.scroll}>
              <View
                onLayout={(e) => {
                  naturalHeight.current = e.nativeEvent.layout.height;
                  if (!measured) setMeasured(true);
                }}
              >
                {children}
              </View>
            </ScrollView>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    shadowColor: '#2A1438',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
  },
  box: { borderRadius: POPOVER.radius, overflow: 'hidden', elevation: 12 },
  scroll: { flexGrow: 0 },
  arrow: { position: 'absolute', width: ARROW, height: ARROW, borderRadius: 3, transform: [{ rotate: '45deg' }], elevation: 12 },
  arrowTop: { top: -ARROW / 2 },
  arrowBottom: { bottom: -ARROW / 2 },
});
