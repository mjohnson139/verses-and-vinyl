import { StyleSheet, View } from 'react-native';

/*
 * Prototype icons (`I.plus`, `I.rep`, `I.link`) drawn with views, as the app
 * has no SVG library: a 24-unit viewBox drawn at a pixel size, `u` px a unit.
 */
interface IconProps {
  color: string;
}

export function PlusIcon({ color }: IconProps) {
  const size = 16;
  const u = size / 24;
  const stroke = 3 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 5 * u, top: 12 * u - stroke / 2, width: 14 * u, height: stroke, borderRadius: stroke / 2, backgroundColor: color }} />
      <View style={{ position: 'absolute', top: 5 * u, left: 12 * u - stroke / 2, height: 14 * u, width: stroke, borderRadius: stroke / 2, backgroundColor: color }} />
    </View>
  );
}

/** Two arrows chasing round a rounded rectangle: ">" at the top right, "<" at the bottom left. */
export function RepeatIcon({ color }: IconProps) {
  const size = 16;
  const u = size / 24;
  const stroke = 2.6 * u;
  const leg = 4 * Math.SQRT2 * u;
  const head = { position: 'absolute', width: leg, height: leg, borderColor: color, transform: [{ rotate: '45deg' }] } as const;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{ position: 'absolute', left: 3 * u, top: 6 * u - stroke / 2, width: 18 * u, height: 5 * u + stroke / 2, borderTopWidth: stroke, borderLeftWidth: stroke, borderTopLeftRadius: 3 * u, borderColor: color }}
      />
      <View
        style={{ position: 'absolute', left: 3 * u, top: 13 * u, width: 18 * u, height: 5 * u + stroke / 2, borderBottomWidth: stroke, borderRightWidth: stroke, borderBottomRightRadius: 3 * u, borderColor: color }}
      />
      <View style={[head, { left: 17 * u - leg / 2, top: 6 * u - leg / 2, borderTopWidth: stroke, borderRightWidth: stroke }]} />
      <View style={[head, { left: 7 * u - leg / 2, top: 18 * u - leg / 2, borderBottomWidth: stroke, borderLeftWidth: stroke }]} />
    </View>
  );
}

/** Two chain links overlapping on the -45° diagonal. */
export function LinkIcon({ color }: IconProps) {
  const size = 14;
  const u = size / 24;
  const stroke = 2.4 * u;
  const pill = { position: 'absolute', top: 8 * u, width: 13 * u, height: 8 * u, borderRadius: 4 * u, borderWidth: stroke, borderColor: color } as const;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.fill, { transform: [{ rotate: '-45deg' }] }]}>
        <View style={[pill, { left: 0.5 * u }]} />
        <View style={[pill, { left: 10.5 * u }]} />
      </View>
    </View>
  );
}

/** A chevron pointing down, for "Hide keyboard" and Move down: a square turned 45° with two sides drawn, from (4, 8) down to (12, 16) and up to (20, 8). */
export function ChevronDownIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 3 * u;
  const side = 8 * Math.SQRT2 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{ position: 'absolute', left: 12 * u - side / 2, top: 8 * u - side / 2, width: side, height: side, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }}
      />
    </View>
  );
}

/** A chevron pointing up (prototype `up`, "M18 15l-6-6-6 6"): the same square, drawn on its top-left sides. */
export function ChevronUpIcon({ color, size = 22 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.6 * u;
  const side = 6 * Math.SQRT2 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{ position: 'absolute', left: 12 * u - side / 2, top: 12 * u - side / 2 + 3 * u, width: side, height: side, borderLeftWidth: stroke, borderTopWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }}
      />
    </View>
  );
}

/** Three dots in a row (prototype `dots`): "more". */
export function DotsIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const dot = 2.6 * u;
  return (
    <View style={{ width: size, height: size }}>
      {[5, 12, 19].map((x) => (
        <View key={x} style={{ position: 'absolute', left: x * u - dot / 2, top: 12 * u - dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color }} />
      ))}
    </View>
  );
}

/** A bin with a lid and handle (prototype `trash`), the bin a rounded box. */
export function TrashIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.4 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 3 * u, top: 6 * u - stroke / 2, width: 18 * u, height: stroke, borderRadius: stroke / 2, backgroundColor: color }} />
      <View style={{ position: 'absolute', left: 8 * u, top: 4 * u, width: 8 * u, height: 2 * u + stroke / 2, borderWidth: stroke, borderBottomWidth: 0, borderColor: color }} />
      <View
        style={{ position: 'absolute', left: 5.5 * u, top: 6 * u, width: 13 * u, height: 14 * u, borderWidth: stroke, borderTopWidth: 0, borderBottomLeftRadius: 2 * u, borderBottomRightRadius: 2 * u, borderColor: color }}
      />
    </View>
  );
}

/** Two overlapping pages: the usual copy icon. */
export function CopyIcon({ color, size = 18 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.2 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 3 * u, top: 3 * u, width: 12 * u, height: 13 * u, borderWidth: stroke, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 2.5 * u, borderColor: color }} />
      <View style={{ position: 'absolute', left: 8 * u, top: 8 * u, width: 13 * u, height: 13 * u, borderWidth: stroke, borderRadius: 2.5 * u, borderColor: color }} />
    </View>
  );
}

/** A tick: what the copy icon turns into for a moment after a copy. */
export function CheckIcon({ color, size = 18 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.8 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 6 * u, top: 6 * u, width: 6 * u, height: 12 * u, borderRightWidth: stroke, borderBottomWidth: stroke, borderColor: color, transform: [{ translateX: 3 * u }, { rotate: '45deg' }] }} />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } });

/** A gear: a ring with eight teeth. */
export function GearIcon({ color, size = 22 }: IconProps & { size?: number }) {
  const u = size / 24;
  const tooth = { position: 'absolute', left: 10.5 * u, top: 1 * u, width: 3 * u, height: 22 * u, borderRadius: 1.5 * u, backgroundColor: color } as const;
  return (
    <View style={{ width: size, height: size }}>
      {[0, 45, 90, 135].map((deg) => (
        <View key={deg} style={[tooth, { transform: [{ rotate: `${deg}deg` }] }]} />
      ))}
      <View style={{ position: 'absolute', left: 4.5 * u, top: 4.5 * u, width: 15 * u, height: 15 * u, borderRadius: 7.5 * u, borderWidth: 3 * u, borderColor: color, backgroundColor: 'transparent' }} />
    </View>
  );
}

/** A four-point spark: two thin diamonds crossing, drawn from squares turned 45°. */
export function SparkIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const arm = (w: number, h: number) => ({ position: 'absolute', left: 12 * u - w / 2, top: 12 * u - h / 2, width: w, height: h, borderRadius: Math.min(w, h) / 2, backgroundColor: color }) as const;
  return (
    <View style={{ width: size, height: size }}>
      <View style={arm(3 * u, 22 * u)} />
      <View style={arm(22 * u, 3 * u)} />
      <View style={[arm(3 * u, 12 * u), { transform: [{ rotate: '45deg' }] }]} />
      <View style={[arm(3 * u, 12 * u), { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
}
