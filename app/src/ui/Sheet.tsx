import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { BackHandler, Keyboard, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import type { GestureType } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { ReduceMotion, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { spring, timing } from './motion';
import { sheetDragOffset, sheetTopRoom, shouldCloseSheet } from './sheetDrag';
import { COLUMN, color } from './theme';

interface SheetScroll {
  native: GestureType;
  scrollY: SharedValue<number>;
}
const SheetScrollContext = createContext<SheetScroll | null>(null);

interface SheetProps {
  visible: boolean;
  /** The songwriter asked to close (scrim, drag down, Android back). The parent then sets `visible` false. */
  onClose: () => void;
  /** A share of the window height. */
  maxHeight?: number;
  /** Rises with the keyboard, and shrinks so its top stays on screen. Closing puts the keyboard away with it. */
  avoidKeyboard?: boolean;
  /**
   * Drawn in the page, over the screen it is rendered in, instead of in a Modal window. While it closes, taps go
   * straight through to the page, and anything rendered after it (a toast) stays above it and tappable (Arrange).
   * Render it where it isn't clipped, after the page's content.
   */
  inline?: boolean;
  /** The scrim button's accessibility label. */
  closeLabel: string;
  scrimTestID?: string;
  /** The sheet's own look (colour, corners, border). */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Our own bottom sheet: springs up with a soft shadow and no tint over the
 * screen, and closes by dragging down, tapping outside it or Android back. It stays mounted while it
 * closes, so the parent keeps passing the last content for the exit.
 */
export function Sheet({ visible, onClose, maxHeight = 0.9, avoidKeyboard, inline, closeLabel, scrimTestID, style, children }: SheetProps) {
  const { height: windowHeight } = useWindowDimensions();
  const topRoom = sheetTopRoom(useSafeAreaInsets().top);
  const reduced = useReducedMotion();
  const keyboard = useReanimatedKeyboardAnimation();
  const [shown, setShown] = useState(visible);
  const [height, setHeight] = useState(0);
  if (visible && !shown) setShown(true);
  // Closed again before it was ever measured: nothing to animate.
  if (!visible && shown && height === 0) setShown(false);
  const measured = height > 0;

  const offscreen = reduced ? 0 : windowHeight;
  // translateY in pt: 0 open, the sheet's height closed. Reduce Motion fades in place instead.
  const y = useSharedValue(offscreen);
  const sheetHeight = useSharedValue(0);
  const fade = useSharedValue(reduced ? 0 : 1);
  const scrollY = useSharedValue(0);
  const releaseVelocity = useSharedValue(0);
  const startY = useSharedValue(0);
  // The finger's translation at which the sheet began following it; NaN while the content is still scrolling.
  const base = useSharedValue(Number.NaN);
  const native = useMemo(() => Gesture.Native(), []);

  const hide = () => {
    setShown(false);
    setHeight(0);
    y.set(offscreen);
    fade.set(reduced ? 0 : 1);
    scrollY.set(0);
  };

  // The keyboard leaves with the sheet, not after it (a tempo typed in Key & tempo).
  useEffect(() => {
    if (!visible && avoidKeyboard) Keyboard.dismiss();
  }, [visible, avoidKeyboard]);

  // Runs when the sheet opens or closes, and once it is first measured; not when its height changes while it moves.
  useEffect(() => {
    if (!measured) return;
    if (reduced) {
      y.set(0);
      const fadeTo = { ...timing.quick, reduceMotion: ReduceMotion.Never };
      fade.set(withTiming(visible ? 1 : 0, fadeTo, (finished) => (!visible && finished ? scheduleOnRN(hide) : undefined)));
    } else if (visible) {
      // From just below the screen, not the window's height away, so the header fold and the song's scroll start with it.
      if (y.get() > sheetHeight.get()) y.set(sheetHeight.get());
      y.set(withSpring(0, spring.sheet));
    } else {
      const keyboardGap = avoidKeyboard ? Math.max(0, -keyboard.height.get()) : 0;
      const config = { ...spring.sheet, velocity: releaseVelocity.get() };
      y.set(withSpring(sheetHeight.get() + keyboardGap, config, (finished) => (finished ? scheduleOnRN(hide) : undefined)));
    }
    releaseVelocity.set(0);
    // `hide` and the shared values are stable for a mounted sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, measured, reduced]);

  // Android back closes an in-page sheet (a Modal gets it through onRequestClose).
  useEffect(() => {
    if (!inline || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [inline, visible, onClose]);

  const pan = useMemo(() => {
    return Gesture.Pan()
      .activeOffsetY([-8, 8])
      .failOffsetX([-16, 16])
      .simultaneousWithExternalGesture(native)
      .onStart(() => {
        'worklet';
        startY.set(y.get());
        base.set(scrollY.get() <= 0 ? 0 : Number.NaN);
      })
      .onUpdate((e) => {
        'worklet';
        if (scrollY.get() > 0) {
          base.set(Number.NaN);
          if (y.get() !== 0) y.set(0);
          return;
        }
        if (Number.isNaN(base.get())) base.set(e.translationY);
        y.set(sheetDragOffset(startY.get(), e.translationY, base.get()));
      })
      .onEnd((e) => {
        'worklet';
        if (shouldCloseSheet(y.get(), sheetHeight.get(), e.velocityY)) {
          releaseVelocity.set(e.velocityY);
          scheduleOnRN(onClose);
        } else {
          y.set(withSpring(0, { ...spring.sheet, velocity: e.velocityY }));
        }
      });
  }, [native, onClose, scrollY, sheetHeight, y, releaseVelocity, startY, base]);

  const maxPx = useMemo(() => windowHeight * maxHeight, [windowHeight, maxHeight]);
  const rootStyle = useAnimatedStyle(() => ({
    paddingBottom: avoidKeyboard ? Math.max(0, -keyboard.height.get()) : 0,
  }));
  const sheetStyle = useAnimatedStyle(() => {
    const room = avoidKeyboard ? windowHeight + keyboard.height.get() - topRoom : maxPx;
    return {
      maxHeight: Math.min(maxPx, room),
      opacity: reduced ? fade.get() : 1,
      transform: [{ translateY: y.get() }],
    };
  });

  const scroll = useMemo(() => ({ native, scrollY }), [native, scrollY]);

  const body = (
    <>
      {/* No tint over the screen (owner, 2026-12-10: the tint looked odd as it slid in and out). A clear
          layer still takes a tap outside the sheet, and the sheet's own shadow sets it apart. */}
      <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} testID={scrimTestID} />
      </View>
      <Animated.View style={[styles.overlay, rootStyle]} pointerEvents="box-none">
        <GestureDetector gesture={pan}>
          <Animated.View
            style={[styles.sheet, style, sheetStyle]}
            accessibilityViewIsModal
            pointerEvents={visible ? 'auto' : 'none'}
            onLayout={(e) => {
              sheetHeight.set(e.nativeEvent.layout.height);
              setHeight(e.nativeEvent.layout.height);
            }}
          >
            <SheetScrollContext.Provider value={scroll}>{children}</SheetScrollContext.Provider>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </>
  );

  if (inline) {
    return shown ? (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {body}
      </View>
    ) : null;
  }
  return (
    <Modal visible={shown} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>{body}</GestureHandlerRootView>
    </Modal>
  );
}

/** The small bar at the top of a sheet: it says that the sheet can be dragged down. Draw it before the sheet's scroll view. */
export function SheetGrab() {
  return <View style={styles.grab} testID="sheet-grab" />;
}

type ScrollProps = Omit<ComponentProps<typeof Animated.ScrollView>, 'onScroll'>;

/**
 * The sheet's scrolling content. The sheet follows a downward drag only while
 * this is scrolled to the top; otherwise the content scrolls.
 */
export function SheetScrollView({ style, ...props }: ScrollProps) {
  const sheet = useContext(SheetScrollContext);
  const onScroll = useAnimatedScrollHandler((e) => {
    sheet?.scrollY.set(e.contentOffset.y);
  });
  const view = <Animated.ScrollView bounces={false} scrollEventThrottle={16} {...props} style={[styles.scroll, style]} onScroll={onScroll} />;
  return sheet ? <GestureDetector gesture={sheet.native}>{view}</GestureDetector> : view;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: COLUMN,
    alignSelf: 'center',
    overflow: 'hidden',
    // An outset shadow is drawn outside the box, so overflow: 'hidden' does not clip it.
    boxShadow: '0 -6px 24px rgba(42, 20, 56, 0.14)',
  },
  scroll: { flexGrow: 0 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginTop: 8, marginBottom: 8 },
});
