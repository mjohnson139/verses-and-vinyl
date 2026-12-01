import { cleanSymbol, MAX_CHORD_SYMBOL } from '../anchors';
import { COMMON_CHORDS, keyChords } from '../chords';
import { NOTES } from '../details';

describe('keyChords', () => {
  it('gives the diatonic chords and colours of a major key', () => {
    expect(keyChords('G major')).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'Gadd9', 'Dsus4', 'Em7', 'Am7', 'Cmaj7', 'D7']);
  });

  it('gives the chords of a minor key', () => {
    expect(keyChords('A minor')).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G', 'Am7', 'Dm7', 'Fmaj7', 'E', 'Gsus4']);
  });

  it('wraps round the octave and keeps the picker spelling', () => {
    expect(keyChords('Bb major').slice(0, 6)).toEqual(['Bb', 'Cm', 'Dm', 'Eb', 'F', 'Gm']);
    expect(keyChords('F# minor').slice(0, 7)).toEqual(['F#m', 'Abdim', 'A', 'Bm', 'C#m', 'D', 'E']);
  });

  it('falls back to the common chords with no key or one it cannot read', () => {
    for (const k of ['', null, undefined, 'G', 'g major', 'H major', 'G  major', 'G major ', 'Db major']) {
      expect(keyChords(k)).toBe(COMMON_CHORDS);
    }
  });

  it('gives twelve distinct chords that survive cleanSymbol for every key', () => {
    for (const note of NOTES) {
      for (const mode of ['major', 'minor']) {
        const chords = keyChords(`${note} ${mode}`);
        expect(chords).toHaveLength(12);
        expect(new Set(chords).size).toBe(12);
        for (const c of chords) {
          expect(c.length).toBeLessThanOrEqual(MAX_CHORD_SYMBOL);
          expect(cleanSymbol(c)).toBe(c);
        }
      }
    }
  });
});
