import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { duration } from '../ui/motion';
import { color } from '../ui/theme';
import type { Point } from './ChordPicker';
import { flightPath } from './chordFlightPath';

export interface Flight {
  /** New for each flight, so a second chord picked quickly starts its own. */
  id: number;
  symbol: string;
  /** Window coordinates: where the finger pressed, and the middle of the chord's pill over its letter. */
  from: Point;
  to: Point;
}

interface Props {
  flight: Flight | null;
  /** Called with the flight's id when it lands or is cut short by the next one. */
  onLanded: (id: number) => void;
}

const FLY = { duration: duration.flight, easing: Easing.bezier(0.3, 0, 0.2, 1), reduceMotion: ReduceMotion.System };

/**
 * A placed chord flies from the chip the finger pressed to its letter, on a
 * small arc, shrinking from chip size to pill size. The real pill pops in as
 * it lands (`ChordLine`'s `landing`). Draw it last, over the whole screen.
 */
export function ChordFlight({ flight, onLanded }: Props) {
  const container = useRef<ComponentRef<typeof View>>(null);
  const [origin, setOrigin] = useState<Point | null>(null);
  const t = useSharedValue(0);
  const width = useSharedValue(0);

  useEffect(() => {
    if (!flight) return;
    const id = flight.id;
    t.set(0);
    t.set(withTiming(1, FLY, () => scheduleOnRN(onLanded, id)));
    // One flight per id; `onLanded` is stable enough for the flight it was given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight?.id]);

  const from = flight && origin ? { x: flight.from.x - origin.x, y: flight.from.y - origin.y } : { x: 0, y: 0 };
  const to = flight && origin ? { x: flight.to.x - origin.x, y: flight.to.y - origin.y } : { x: 0, y: 0 };
  const style = useAnimatedStyle(() => {
    const p = flightPath(from, to, t.get());
    return {
      // Hidden for the frame before its width is known, so it doesn't start half a token off.
      opacity: width.get() > 0 ? p.opacity : 0,
      transform: [{ translateX: p.x - width.get() / 2 }, { translateY: p.y - TOKEN_HEIGHT / 2 }, { scale: p.scale }],
    };
  });

  return (
    <View
      ref={container}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={() => container.current?.measureInWindow((x, y) => setOrigin({ x, y }))}
    >
      {flight && origin ? (
        <Animated.View key={flight.id} style={[styles.token, style]} onLayout={(e) => width.set(e.nativeEvent.layout.width)} testID="chord-flight">
          <Text style={styles.text}>{flight.symbol}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const TOKEN_HEIGHT = 42;

const styles = StyleSheet.create({
  token: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: TOKEN_HEIGHT,
    minWidth: 52,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: color.pink,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: color.pinkDeep,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  text: { fontSize: 15, fontWeight: '800', color: '#fff' },
});
