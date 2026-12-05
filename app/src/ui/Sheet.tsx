import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import type { GestureType } from "react-native-gesture-handler";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, {
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  SHEET_CLOSE_SHARE,
  SHEET_CLOSE_VELOCITY,
  spring,
  timing,
} from "./motion";
import { COLUMN } from "./theme";

/** How far an upward drag may pull the sheet (pt) before it stops. */
const PULL_UP_MAX = 16;
/** Room kept above a sheet that shrinks for the keyboard (pt). */
const TOP_ROOM = 40;
const clamp01 = (n: number) => {
  "worklet";
  return Math.min(1, Math.max(0, n));
};

interface SheetScroll {
  native: GestureType;
  scrollY: SharedValue<number>;
}
const SheetScrollContext = createContext<SheetScroll | null>(null);

interface SheetProps {
  visible: boolean;
  /** The songwriter asked to close (scrim, drag down, Android back). The parent then sets `visible` false. */
  onClose: () => void;
  /** Written on the UI thread as the sheet moves: 0 closed, 1 open, following a drag too. */
  progress?: SharedValue<number>;
  /** A share of the window height. */
  maxHeight?: number;
  /** Rises with the keyboard, and shrinks so its top stays on screen. */
  avoidKeyboard?: boolean;
  /** The scrim button's accessibility label. */
  closeLabel: string;
  scrimTestID?: string;
  scrimOpacity?: number;
  /** The sheet's own look (colour, corners, border). */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Our own bottom sheet: springs up over a scrim that fades, and closes by
 * dragging down, tapping the scrim or Android back. It stays mounted while it
 * closes, so the parent keeps passing the last content for the exit.
 */
export function Sheet({
  visible,
  onClose,
  progress,
  maxHeight = 0.9,
  avoidKeyboard,
  closeLabel,
  scrimTestID,
  scrimOpacity = 0.16,
  style,
  children,
}: SheetProps) {
  const { height: windowHeight } = useWindowDimensions();
  const reduced = useReducedMotion();
  const keyboard = useReanimatedKeyboardAnimation();
  const [shown, setShown] = useState(visible);
  const [height, setHeight] = useState(0);
  if (visible && !shown) setShown(true);
  // Closed again before it was ever measured: nothing to animate.
  if (!visible && shown && height === 0) setShown(false);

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

  useEffect(() => {
    if (height === 0) return;
    if (reduced) {
      y.set(0);
      const fadeTo = { ...timing.quick, reduceMotion: ReduceMotion.Never };
      fade.set(
        withTiming(visible ? 1 : 0, fadeTo, (finished) =>
          !visible && finished ? scheduleOnRN(hide) : undefined,
        ),
      );
    } else if (visible) {
      y.set(withSpring(0, spring.sheet));
    } else {
      const keyboardGap = avoidKeyboard
        ? Math.max(0, -keyboard.height.get())
        : 0;
      const config = { ...spring.sheet, velocity: releaseVelocity.get() };
      y.set(
        withSpring(height + keyboardGap, config, (finished) =>
          finished ? scheduleOnRN(hide) : undefined,
        ),
      );
    }
    releaseVelocity.set(0);
    // `hide` and the shared values are stable for a mounted sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, height, reduced]);

  // How much of the sheet is showing, 0..1: the scrim's opacity and the screen's `progress`.
  useAnimatedReaction(
    () => {
      const h = sheetHeight.get();
      const slid = h > 0 ? clamp01(y.get() / h) : reduced ? 0 : 1;
      return (reduced ? fade.get() : 1) * (1 - slid);
    },
    (reveal) => progress?.set(reveal),
  );

  const pan = useMemo(() => {
    return Gesture.Pan()
      .activeOffsetY([-8, 8])
      .failOffsetX([-16, 16])
      .simultaneousWithExternalGesture(native)
      .onStart(() => {
        "worklet";
        startY.set(y.get());
        base.set(scrollY.get() <= 0 ? 0 : Number.NaN);
      })
      .onUpdate((e) => {
        "worklet";
        if (scrollY.get() > 0) {
          base.set(Number.NaN);
          if (y.get() !== 0) y.set(0);
          return;
        }
        if (Number.isNaN(base.get())) base.set(e.translationY);
        const drag = startY.get() + e.translationY - base.get();
        y.set(drag >= 0 ? drag : Math.max(-PULL_UP_MAX, drag * 0.3));
      })
      .onEnd((e) => {
        "worklet";
        const h = sheetHeight.get();
        const far = y.get() > h * SHEET_CLOSE_SHARE;
        const flung = y.get() > 4 && e.velocityY > SHEET_CLOSE_VELOCITY;
        if (far || flung) {
          releaseVelocity.set(e.velocityY);
          scheduleOnRN(onClose);
        } else {
          y.set(withSpring(0, { ...spring.sheet, velocity: e.velocityY }));
        }
      });
  }, [native, onClose, scrollY, sheetHeight, y, releaseVelocity, startY, base]);

  const maxPx = useMemo(
    () => windowHeight * maxHeight,
    [windowHeight, maxHeight],
  );
  const rootStyle = useAnimatedStyle(() => ({
    paddingBottom: avoidKeyboard ? Math.max(0, -keyboard.height.get()) : 0,
  }));
  const sheetStyle = useAnimatedStyle(() => {
    const room = avoidKeyboard
      ? windowHeight + keyboard.height.get() - TOP_ROOM
      : maxPx;
    return {
      maxHeight: Math.min(maxPx, room),
      opacity: reduced ? fade.get() : 1,
      transform: [{ translateY: y.get() }],
    };
  });
  const scrimStyle = useAnimatedStyle(() => {
    const h = sheetHeight.get();
    const slid = h > 0 ? clamp01(y.get() / h) : reduced ? 0 : 1;
    return { opacity: (reduced ? fade.get() : 1) * (1 - slid) };
  });

  const scroll = useMemo(() => ({ native, scrollY }), [native, scrollY]);

  return (
    <Modal
      visible={shown}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `rgba(42, 20, 56, ${scrimOpacity})` },
            scrimStyle,
          ]}
          pointerEvents={visible ? "auto" : "none"}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={closeLabel}
            testID={scrimTestID}
          />
        </Animated.View>
        <Animated.View
          style={[styles.overlay, rootStyle]}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[styles.sheet, style, sheetStyle]}
              accessibilityViewIsModal
              pointerEvents={visible ? "auto" : "none"}
              onLayout={(e) => {
                sheetHeight.set(e.nativeEvent.layout.height);
                setHeight(e.nativeEvent.layout.height);
              }}
            >
              <SheetScrollContext.Provider value={scroll}>
                {children}
              </SheetScrollContext.Provider>
            </Animated.View>
          </GestureDetector>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

type ScrollProps = Omit<ComponentProps<typeof Animated.ScrollView>, "onScroll">;

/**
 * The sheet's scrolling content. The sheet follows a downward drag only while
 * this is scrolled to the top; otherwise the content scrolls.
 */
export function SheetScrollView({ style, ...props }: ScrollProps) {
  const sheet = useContext(SheetScrollContext);
  const onScroll = useAnimatedScrollHandler((e) => {
    sheet?.scrollY.set(e.contentOffset.y);
  });
  const view = (
    <Animated.ScrollView
      bounces={false}
      scrollEventThrottle={16}
      {...props}
      style={[styles.scroll, style]}
      onScroll={onScroll}
    />
  );
  return sheet ? (
    <GestureDetector gesture={sheet.native}>{view}</GestureDetector>
  ) : (
    view
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    maxWidth: COLUMN,
    alignSelf: "center",
    overflow: "hidden",
  },
  scroll: { flexGrow: 0 },
});
