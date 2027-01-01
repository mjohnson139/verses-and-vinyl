/**
 * Guitar fingerings for chord symbols, in standard tuning. Three steps, first match wins:
 * a table of common open shapes, a barre shape moved up the neck, then a search.
 * `__tests__/chordShapes.test.ts` proves each shape against the notes of its chord.
 */
import { pitchClass } from './transpose';

/** Six absolute frets, low E string first. 0 is an open string, null is a muted string. */
export type ChordShape = readonly (number | null)[];

export interface ChordNotes {
  root: number;
  /** Semitones above the root, root first. */
  intervals: readonly number[];
  /** The note after the slash, else the root. */
  bass: number;
}

/** Open strings as semitones above low E, and the pitch class of low E. */
const STRINGS = [0, 5, 10, 15, 19, 24];
const LOW_E = 4;
export const MAX_FINGERS = 4;
/** The widest stretch, from the lowest to the highest pressed fret. */
export const MAX_SPAN = 3;
/** Above this fret, a search for a lower shape comes before the barre shape. */
const HIGHEST_BARRE = 7;

const QUALITIES: Record<string, readonly number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 4, 7, 9, 2],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], mmaj7: [0, 3, 7, 11],
  dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug7: [0, 4, 8, 10],
  9: [0, 4, 7, 10, 2], maj9: [0, 4, 7, 11, 2], m9: [0, 3, 7, 10, 2], '7b9': [0, 4, 7, 10, 1], '7#9': [0, 4, 7, 10, 3],
  11: [0, 4, 7, 10, 5], m11: [0, 3, 7, 10, 5], 13: [0, 4, 7, 10, 9],
  add9: [0, 4, 7, 2], madd9: [0, 3, 7, 2], add4: [0, 4, 7, 5],
  sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 2],
};

const ALIASES: Record<string, string> = {
  maj: '', M: '', min: 'm', '-': 'm', o: 'dim', '°': 'dim', o7: 'dim7', '°7': 'dim7', '+': 'aug', '+7': 'aug7',
  M7: 'maj7', ma7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', min7: 'm7', '-7': 'm7', 'ø': 'm7b5', 'ø7': 'm7b5', '-7b5': 'm7b5', min7b5: 'm7b5',
  mM7: 'mmaj7', mMaj7: 'mmaj7', M9: 'maj9', min9: 'm9', min6: 'm6', '6/9': '69', '6add9': '69', dom7: '7',
  '2': 'sus2', '4': 'add4', add2: 'add9', madd2: 'madd9', add11: 'add4', sus: 'sus4', '7sus': '7sus4', '9sus': '9sus4',
};

function readSymbol(symbol: string): (ChordNotes & { quality: string }) | null {
  const m = /^([A-G][#b♯♭]?)(.*?)(?:\/([A-G][#b♯♭]?))?$/.exec(symbol.trim());
  if (!m) return null;
  const raw = m[2]!.replace(/[()\s]/g, '').replace(/♭/g, 'b').replace(/♯/g, '#');
  const quality = ALIASES[raw] ?? raw;
  const intervals = Object.hasOwn(QUALITIES, quality) ? QUALITIES[quality] : undefined;
  if (!intervals) return null;
  const root = pitchClass(m[1]!)!;
  return { root, quality, intervals, bass: m[3] ? pitchClass(m[3])! : root };
}

/** The notes of a chord symbol, or null when the app can't read it ('N.C.', 'riff'). */
export function chordNotes(symbol: string): ChordNotes | null {
  const c = readSymbol(symbol);
  return c && { root: c.root, intervals: c.intervals, bass: c.bass };
}

/** 'x32033' -> [null, 3, 2, 0, 3, 3]. One character for each string. */
const frets = (text: string): ChordShape => [...text].map((c) => (c === 'x' ? null : +c));

/** Common first-position shapes. G and Cadd9 keep the same two fingers on the high strings, as in the owner's sheet. */
export const OPEN_SHAPES: Record<string, string> = {
  C: 'x32010', D: 'xx0232', E: '022100', G: '320033', A: 'x02220',
  Cm: 'x35543', Dm: 'xx0231', Em: '022000', Am: 'x02210',
  C7: 'x32310', D7: 'xx0212', E7: '020100', G7: '320001', A7: 'x02020', B7: 'x21202',
  Cmaj7: 'x32000', Dmaj7: 'xx0222', Emaj7: '021100', Fmaj7: 'xx3210', Gmaj7: '320002', Amaj7: 'x02120',
  Dm7: 'xx0211', Em7: '022030', Am7: 'x02010', Bm7: 'x20202',
  Cadd9: 'x32033', Dadd9: 'x54230', Eadd9: '022102', Fadd9: 'xx3213', Gadd9: '320203', Aadd9: 'x02420',
  Dsus2: 'xx0230', Asus2: 'x02200', Csus2: 'x30033',
  Csus4: 'x33011', Dsus4: 'xx0233', Esus4: '022200', Gsus4: '330013', Asus4: 'x02230',
  Ddim: 'xx0131', E5: '022xxx', A5: 'x022xx',
  'C/E': '032010', 'C/G': '332010', 'C/B': 'x22010', 'D/F#': '2x0232', 'D/A': 'x00232', 'E/G#': '4x2400',
  'F/C': 'x33211', 'F/A': 'x03211', 'G/B': 'x20033', 'G/D': 'xx0003', 'A/C#': 'x42220', 'A/E': '002220',
  'Am/G': '302210', 'Am/E': '002210', 'Em/D': 'xx0000', 'Em/G': '322000',
};

/** Barre shapes as frets above the barre, rooted on the low E or the A string. */
const ON_E: Record<string, string> = {
  '': '022100', m: '022000', 7: '020100', m7: '020000', maj7: '0x110x', sus4: '022200', '7sus4': '020200', 5: '022xxx',
};
const ON_A: Record<string, string> = {
  '': 'x02220', m: 'x02210', 7: 'x02020', m7: 'x02010', maj7: 'x02120', sus2: 'x02200', sus4: 'x02230', '7sus4': 'x02030',
  5: 'x022xx', dim: 'x0121x', m7b5: 'x0101x',
};

const keyOf = (c: { root: number; quality: string; bass: number }) => `${c.root}:${c.quality}:${c.bass}`;
const OPEN_BY_KEY = new Map(Object.entries(OPEN_SHAPES).map(([symbol, text]) => [keyOf(readSymbol(symbol)!), frets(text)]));

function barreShape(c: { root: number; quality: string }): ChordShape | null {
  const options: { at: number; text: string | undefined }[] = [
    { at: (c.root - LOW_E + 12) % 12 || 12, text: ON_E[c.quality] },
    { at: (c.root - LOW_E - 5 + 24) % 12 || 12, text: ON_A[c.quality] },
  ];
  const best = options.filter((o) => o.text).sort((a, b) => a.at - b.at)[0];
  return best ? frets(best.text!).map((f) => (f === null ? null : f + best.at)) : null;
}

/** A first finger laid over several strings: `from` and `to` are string indexes, low E is 0. Null when it is not needed. */
export function barreOf(shape: ChordShape): { fret: number; from: number; to: number } | null {
  const pressed = shape.filter((f): f is number => !!f);
  if (pressed.length <= MAX_FINGERS) return null;
  const fret = Math.min(...pressed);
  const from = shape.indexOf(fret);
  const to = shape.lastIndexOf(fret);
  // The finger would also press an open string that it lies on.
  if (from === to || shape.slice(from, to + 1).includes(0)) return null;
  return { fret, from, to };
}

/** How many fingers a shape needs; a barre is one finger. */
export function fingersFor(shape: ChordShape): number {
  const pressed = shape.filter((f): f is number => !!f);
  const barre = barreOf(shape);
  return barre ? 1 + pressed.filter((f) => f !== barre.fret).length : pressed.length;
}

/** The pitch class of each string that sounds, low string first. */
export function soundingNotes(shape: ChordShape): number[] {
  return shape.flatMap((f, i) => (f === null ? [] : [(LOW_E + STRINGS[i]! + f) % 12]));
}

/** Looks for the easiest shape: every chord note (the fifth may go when there are four or more), and the right bass. */
function searchShape(c: ChordNotes): ChordShape | null {
  const tones = new Set([...c.intervals.map((i) => (c.root + i) % 12), c.bass]);
  const needed = [...tones].filter((t) => c.intervals.length < 4 || t === c.bass || t !== (c.root + 7) % 12);
  let best: ChordShape | null = null;
  let bestCost = Infinity;
  const consider = (shape: (number | null)[]) => {
    const notes = soundingNotes(shape);
    if (notes.length < Math.min(4, needed.length + 1) || notes[0] !== c.bass) return;
    if (needed.some((t) => !notes.includes(t)) || fingersFor(shape) > MAX_FINGERS) return;
    const first = shape.findIndex((f) => f !== null);
    const last = 5 - [...shape].reverse().findIndex((f) => f !== null);
    const innerMutes = shape.slice(first, last).filter((f) => f === null).length;
    const top = Math.max(...shape.map((f) => f ?? 0));
    const cost = top * 2 + fingersFor(shape) * 1.5 + (barreOf(shape) ? 2 : 0) + innerMutes * 5 + (6 - notes.length) * 2;
    if (cost < bestCost) {
      bestCost = cost;
      best = shape.slice();
    }
  };
  for (let low = 1; low <= 9; low++) {
    const walk = (shape: (number | null)[]) => {
      const i = shape.length;
      if (i === 6) return consider(shape);
      walk([...shape, null]);
      for (const f of [0, low, low + 1, low + 2, low + MAX_SPAN]) {
        if (tones.has((LOW_E + STRINGS[i]! + f) % 12)) walk([...shape, f]);
      }
    };
    walk([]);
  }
  return best;
}

const found = new Map<string, ChordShape | null>();

/** A playable shape for a chord symbol, or null when the app can't read the symbol or finds no shape. */
export function chordShape(symbol: string): ChordShape | null {
  const c = readSymbol(symbol);
  if (!c) return null;
  const key = keyOf(c);
  let shape = found.get(key);
  if (shape === undefined) {
    const barre = c.bass === c.root ? barreShape(c) : null;
    const nearNut = barre && Math.min(...barre.map((f) => f ?? Infinity)) <= HIGHEST_BARRE;
    shape = OPEN_BY_KEY.get(key) ?? (nearNut ? barre : (searchShape(c) ?? barre));
    found.set(key, shape);
  }
  return shape;
}

/** 'x32033'; frets above 9 are written with dashes: 'x-10-12-12-11-10'. */
export function shapeText(shape: ChordShape): string {
  return shape.map((f) => f ?? 'x').join(shape.some((f) => (f ?? 0) > 9) ? '-' : '');
}
