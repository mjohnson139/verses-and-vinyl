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

/** A chevron pointing down, for "Hide keyboard": a square turned 45° with two sides drawn, from (4, 8) down to (12, 16) and up to (20, 8). */
export function ChevronDownIcon({ color }: IconProps) {
  const size = 20;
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

/** Three dots in a row: the "⋯" button (prototype `I.dots`, 24-unit box, dots at x 5, 12, 19). */
export function DotsIcon({ color }: IconProps) {
  const size = 20;
  const u = size / 24;
  const dot = 3.6 * u;
  return (
    <View style={{ width: size, height: size }}>
      {[5, 12, 19].map((x) => (
        <View key={x} style={{ position: 'absolute', left: x * u - dot / 2, top: 12 * u - dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color }} />
      ))}
    </View>
  );
}

/** A chevron: the square's two sides drawn, turned 45° (prototype `I.up` "M18 15l-6-6-6 6", `I.down` "M6 9l6 6 6-6"). */
function Chevron({ color, up }: IconProps & { up: boolean }) {
  const size = 22;
  const u = size / 24;
  const stroke = 2.6 * u;
  const side = 6 * Math.SQRT2 * u;
  // The square's centre sits 6 units from the tip: below it for ^, above it for v.
  const centre = up ? 15 * u : 9 * u;
  const sides = up ? { borderLeftWidth: stroke, borderTopWidth: stroke } : { borderRightWidth: stroke, borderBottomWidth: stroke };
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 12 * u - side / 2, top: centre - side / 2, width: side, height: side, borderColor: color, transform: [{ rotate: '45deg' }], ...sides }} />
    </View>
  );
}

export function UpIcon({ color }: IconProps) {
  return <Chevron color={color} up />;
}

export function DownIcon({ color }: IconProps) {
  return <Chevron color={color} up={false} />;
}

/** A bin: lid, handle and a body that narrows to the bottom (prototype `I.trash`). */
export function TrashIcon({ color }: IconProps) {
  const size = 20;
  const u = size / 24;
  const stroke = 2.4 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 3 * u, top: 6 * u - stroke / 2, width: 18 * u, height: stroke, borderRadius: stroke / 2, backgroundColor: color }} />
      <View style={{ position: 'absolute', left: 8 * u, top: 3 * u, width: 8 * u, height: 3 * u, borderTopWidth: stroke, borderLeftWidth: stroke, borderRightWidth: stroke, borderColor: color }} />
      <View style={{ position: 'absolute', left: 5.5 * u, top: 6 * u, width: 13 * u, height: 14 * u, borderLeftWidth: stroke, borderRightWidth: stroke, borderBottomWidth: stroke, borderBottomLeftRadius: 2 * u, borderBottomRightRadius: 2 * u, borderColor: color }} />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } });
