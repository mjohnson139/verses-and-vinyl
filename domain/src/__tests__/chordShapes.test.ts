import { KEYS } from '../details';
import { COMMON_CHORDS, keyChords } from '../chords';
import { barreOf, chordNotes, chordShape, fingersFor, MAX_FINGERS, MAX_SPAN, OPEN_SHAPES, shapeText, soundingNotes } from '../chordShapes';
import { transposeChord } from '../transpose';

const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
const QUALITIES = ['', 'm', '5', 'dim', 'aug', '6', 'm6', '7', 'maj7', 'm7', 'dim7', 'm7b5', '9', 'maj9', 'm9', 'add9', 'madd9', 'sus2', 'sus4', '7sus4'];
const SLASHES = ['G/B', 'D/F#', 'C/E', 'F/A', 'F/C', 'Am/G', 'Bb/D', 'Eb/G', 'A/C#', 'E/G#', 'Bm/A', 'C/D', 'G/F'];
const pickers = [...COMMON_CHORDS, ...KEYS.flatMap((k) => [...keyChords(k)])];
const all = [...new Set([...pickers, ...ROOTS.flatMap((r) => QUALITIES.map((q) => r + q)), ...SLASHES, ...Object.keys(OPEN_SHAPES)])];

describe('chordShape (epic #18, R7)', () => {
  it.each(all)('%s is a correct fingering', (symbol) => {
    const shape = chordShape(symbol);
    const chord = chordNotes(symbol)!;
    expect(shape).not.toBeNull();
    expect(shape).toHaveLength(6);
    const notes = soundingNotes(shape!);
    const tones = chord.intervals.map((i) => (chord.root + i) % 12);
    // Only notes of the chord, the right note in the bass, and no missing note. A chord of 4 notes or more may leave out the fifth.
    expect(notes.filter((n) => !tones.includes(n) && n !== chord.bass)).toEqual([]);
    expect(notes[0]).toBe(chord.bass);
    const fifth = (chord.root + 7) % 12;
    expect(tones.filter((t) => !notes.includes(t) && !(tones.length > 3 && t === fifth))).toEqual([]);
    // A hand can play it.
    expect(fingersFor(shape!)).toBeLessThanOrEqual(MAX_FINGERS);
    const pressed = shape!.filter((f): f is number => !!f);
    if (pressed.length) expect(Math.max(...pressed) - Math.min(...pressed)).toBeLessThanOrEqual(MAX_SPAN);
  });

  it("uses the shapes of the owner's sheet", () => {
    expect(['Cadd9', 'Em7', 'D', 'D/F#', 'G'].map((c) => shapeText(chordShape(c)!))).toEqual(['x32033', '022030', 'xx0232', '2x0232', '320033']);
  });

  it('finds a barre only when it needs one', () => {
    expect(barreOf(chordShape('F')!)).toEqual({ fret: 1, from: 0, to: 5 });
    expect(barreOf(chordShape('D')!)).toBeNull();
  });

  it('has no shape for text that is not a chord', () => {
    for (const s of ['', 'N.C.', 'riff', 'H7', 'Gwow', 'GtoString']) expect(chordShape(s)).toBeNull();
  });

  it('writes frets above 9 with dashes', () => {
    expect(shapeText([null, 10, 12, 12, 11, 10])).toBe('x-10-12-12-11-10');
  });
});

describe('transpose', () => {
  it("names the sounding chords of the owner's sheet (capo 3)", () => {
    expect(['Cadd9', 'Em7', 'D', 'D/F#', 'G'].map((c) => transposeChord(c, 3, 'Bb major'))).toEqual(['Ebadd9', 'Gm7', 'F', 'F/A', 'Bb']);
  });

  it('uses sharps in a sharp key, and leaves other text alone', () => {
    expect(transposeChord('F#m', 2, 'E major')).toBe('G#m');
    // Borrowed chords in C, G, D and A minor are flat; a major third in the bass is sharp.
    expect(['F', 'Eb', 'B/D#'].map((c) => transposeChord(c, 5, 'C major'))).toEqual(['Bb', 'Ab', 'E/G#']);
    expect(transposeChord('N.C.', 2)).toBe('N.C.');
    expect(transposeChord('C6/9', 2)).toBe('D6/9');
  });
});
