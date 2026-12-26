import { PixelRatio, StyleSheet, View } from 'react-native';

/*
 * Prototype icons (`I.plus`, `I.rep`, `I.link`) drawn with views, as the app
 * has no SVG library: a 24-unit viewBox drawn at a pixel size, `u` px a unit.
 */
interface IconProps {
  color: string;
}

export function PlusIcon({ color, size = 16 }: IconProps & { size?: number }) {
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

/** A bin with a lid and handle (prototype `trash`): a rounded lid bar, a small handle, a body with two ribs. */
export function TrashIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2 * u;
  const bar = { position: 'absolute', backgroundColor: color, borderRadius: stroke / 2 } as const;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[bar, { left: 3.5 * u, top: 6 * u - stroke / 2, width: 17 * u, height: stroke }]} />
      <View style={{ position: 'absolute', left: 9 * u, top: 3 * u, width: 6 * u, height: 3 * u + stroke / 2, borderWidth: stroke, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: 1.5 * u, borderTopRightRadius: 1.5 * u }} />
      <View
        style={{ position: 'absolute', left: 5.5 * u, top: 7 * u, width: 13 * u, height: 14 * u, borderWidth: stroke, borderTopWidth: 0, borderBottomLeftRadius: 3 * u, borderBottomRightRadius: 3 * u, borderColor: color }}
      />
      <View style={[bar, { left: 10 * u - stroke / 2, top: 10 * u, width: stroke, height: 7 * u }]} />
      <View style={[bar, { left: 14 * u - stroke / 2, top: 10 * u, width: stroke, height: 7 * u }]} />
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

/** A gear, drawn as the usual settings glyph: a ring with eight rounded teeth round it and a small ring in the centre. */
export function GearIcon({ color, size = 22 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.4 * u;
  const tooth = { position: 'absolute', left: 10.4 * u, top: 1 * u, width: 3.2 * u, height: 5 * u, borderRadius: 1.4 * u, backgroundColor: color } as const;
  const ring = (radius: number) => ({ position: 'absolute', left: (12 - radius) * u, top: (12 - radius) * u, width: 2 * radius * u, height: 2 * radius * u, borderRadius: radius * u, borderWidth: stroke, borderColor: color }) as const;
  return (
    <View style={{ width: size, height: size }}>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <View key={deg} style={[styles.fill, { transform: [{ rotate: `${deg}deg` }] }]}>
          <View style={tooth} />
        </View>
      ))}
      <View style={ring(7.5)} />
      <View style={ring(2.8)} />
    </View>
  );
}

/**
 * Magic stars (prototype `I.spark`, a four-point star with curved sides): one big star with a small one top right and a
 * tiny one bottom left. The app has no SVG library, so each star is stacked rows, each as wide as the star is there.
 */
export function SparkIcon({ color, size = 22 }: IconProps & { size?: number }) {
  const u = size / 24;
  // Decoration only: hidden from VoiceOver and TalkBack.
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Star color={color} u={u} cx={10} cy={14} r={9.5} />
      <Star color={color} u={u} cx={19} cy={5} r={4.5} />
      <Star color={color} u={u} cx={3.5} cy={20.5} r={3} />
    </View>
  );
}

const CURVE = 0.55;

/** A four-point star with curved sides: |x/r|^0.55 + |y/r|^0.55 = 1, cut into 1px-high rows. */
function Star({ color, u, cx, cy, r }: { color: string; u: number; cx: number; cy: number; r: number }) {
  // One row per device pixel, so the curved sides stay smooth on a 3x screen.
  const rows = Math.max(3, Math.round(2 * r * u * PixelRatio.get()));
  const rowHeight = (2 * r * u) / rows;
  return (
    <>
      {Array.from({ length: rows }, (_, i) => {
        const y = (i + 0.5) / rows * 2 - 1;
        const half = (1 - Math.abs(y) ** CURVE) ** (1 / CURVE) * r * u;
        return (
          <View
            key={i}
            style={{ position: 'absolute', left: cx * u - half, top: (cy - r) * u + i * rowHeight, width: 2 * half, height: rowHeight + 0.2, backgroundColor: color }}
          />
        );
      })}
    </>
  );
}

/** A pencil over a line (prototype `pen`): the Lyrics tab. The pencil is a box turned -45°, its tip a small square. */
export function PenIcon({ color, size = 18 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.2 * u;
  const length = 19 * u;
  const width = 6 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          position: 'absolute',
          left: 11.5 * u - length / 2,
          top: 11.5 * u - width / 2,
          width: length,
          height: width,
          borderWidth: stroke,
          borderColor: color,
          borderTopRightRadius: width / 2,
          borderBottomRightRadius: width / 2,
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <View style={{ position: 'absolute', left: 12 * u, top: 20 * u - stroke / 2, width: 9 * u, height: stroke, borderRadius: stroke / 2, backgroundColor: color }} />
    </View>
  );
}

/** Two joined notes (prototype `note`): the Chords tab. Two rings, two stems and a beam. */
export function NoteIcon({ color, size = 18 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.2 * u;
  const ring = (cx: number, cy: number) => (
    <View style={{ position: 'absolute', left: (cx - 3) * u - stroke / 2, top: (cy - 3) * u - stroke / 2, width: 6 * u + stroke, height: 6 * u + stroke, borderRadius: 4 * u, borderWidth: stroke, borderColor: color }} />
  );
  const stem = (x: number, top: number, bottom: number) => (
    <View style={{ position: 'absolute', left: x * u - stroke / 2, top: top * u, width: stroke, height: (bottom - top) * u, backgroundColor: color }} />
  );
  const beam = Math.hypot(12, 2) * u;
  return (
    <View style={{ width: size, height: size }}>
      {ring(6, 18)}
      {ring(18, 16)}
      {stem(9, 5, 18)}
      {stem(21, 3, 16)}
      <View style={{ position: 'absolute', left: 15 * u - beam / 2, top: 4 * u - stroke / 2, width: beam, height: stroke, borderRadius: stroke / 2, backgroundColor: color, transform: [{ rotate: '-9.5deg' }] }} />
    </View>
  );
}

/** A chevron pointing left (prototype `back`, "M15 18l-6-6 6-6"): the way back to My Songs. */
export function BackIcon({ color, size = 22 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.6 * u;
  const side = 6 * Math.SQRT2 * u;
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{ position: 'absolute', left: 12 * u - side / 2 + 1.5 * u, top: 12 * u - side / 2, width: side, height: side, borderLeftWidth: stroke, borderBottomWidth: stroke, borderColor: color, transform: [{ rotate: '45deg' }] }}
      />
    </View>
  );
}

/**
 * Add to album: a small copy of the album covers on My Songs (a sleeve with the record inside, cut off at the right
 * edge), all in one colour (owner, 2026-12-13: option B, without the pink and without a plus).
 */
export function AddToAlbumIcon({ color, size = 22, page = '#FFF6F9' }: IconProps & { size?: number; page?: string }) {
  const u = size / 24;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 2 * u, top: 2 * u, width: 20 * u, height: 20 * u, borderRadius: 4 * u, borderWidth: 2 * u, borderColor: color, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 5 * u, top: 0, width: 16 * u, height: 16 * u, borderRadius: 8 * u, backgroundColor: color }} />
        <View style={{ position: 'absolute', left: 11.5 * u, top: 6.5 * u, width: 3 * u, height: 3 * u, borderRadius: 1.5 * u, backgroundColor: page }} />
      </View>
    </View>
  );
}

/** A right-pointing triangle (play), drawn with a border trick. */
export function PlayIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={{
          position: 'absolute',
          left: 7 * u,
          top: 4 * u,
          width: 0,
          height: 0,
          borderTopWidth: 8 * u,
          borderBottomWidth: 8 * u,
          borderLeftWidth: 13 * u,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderLeftColor: color,
        }}
      />
    </View>
  );
}

/** Two bars (pause). */
export function PauseIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const bar = { position: 'absolute', top: 5 * u, width: 4.5 * u, height: 14 * u, borderRadius: 1.2 * u, backgroundColor: color } as const;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[bar, { left: 6 * u }]} />
      <View style={[bar, { left: 13.5 * u }]} />
    </View>
  );
}

/** A tray with an arrow up out of it: the usual share icon. */
export function ShareIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2 * u;
  const bar = { position: 'absolute', backgroundColor: color, borderRadius: stroke / 2 } as const;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: 'absolute', left: 4 * u, top: 10 * u, width: 16 * u, height: 11 * u, borderWidth: stroke, borderTopWidth: 0, borderBottomLeftRadius: 2.5 * u, borderBottomRightRadius: 2.5 * u, borderColor: color }} />
      <View style={[bar, { left: 12 * u - stroke / 2, top: 3 * u, width: stroke, height: 12 * u }]} />
      <View style={[bar, { left: 12 * u - 3.5 * u, top: 5.5 * u, width: 5 * u, height: stroke, transform: [{ rotate: '-45deg' }] }]} />
      <View style={[bar, { left: 12 * u - 1.5 * u, top: 5.5 * u, width: 5 * u, height: stroke, transform: [{ rotate: '45deg' }] }]} />
    </View>
  );
}

/** Two players side by side: a head over round shoulders, one a little behind (the Bands row). */
export function BandIcon({ color, size = 20 }: IconProps & { size?: number }) {
  const u = size / 24;
  const stroke = 2.2 * u;
  const head = (left: number) => ({ position: 'absolute', left: left * u, top: 3 * u, width: 8 * u, height: 8 * u, borderRadius: 4 * u, borderWidth: stroke, borderColor: color }) as const;
  const body = (left: number) =>
    ({ position: 'absolute', left: left * u, top: 14 * u, width: 10 * u, height: 7 * u, borderWidth: stroke, borderBottomWidth: 0, borderTopLeftRadius: 5 * u, borderTopRightRadius: 5 * u, borderColor: color }) as const;
  return (
    <View style={{ width: size, height: size }}>
      <View style={head(3)} />
      <View style={body(2)} />
      <View style={head(13)} />
      <View style={body(12)} />
    </View>
  );
}
