import { describe, expect, it } from 'vitest';
import { demoSoundLine, demoSoundOf, parseDemoSound } from '../demoSound';

describe('demo sound snapshot (#208)', () => {
  it('R1: copies key, tempo, sound, instruments and Instrumental from the song', () => {
    const s = demoSoundOf({ key: 'D minor', bpm: 90, sound: '  dusty lo-fi soul  ', instruments: [' nylon guitar ', '', 'brushed drums'], instrumental: true });
    expect(s).toEqual({ key: 'D minor', bpm: 90, sound: 'dusty lo-fi soul', instruments: ['nylon guitar', 'brushed drums'], instrumental: true });
  });

  it('R1: a song with no settings gives an empty snapshot', () => {
    expect(demoSoundOf({})).toEqual({ key: '', bpm: null, sound: '', instruments: [], instrumental: false });
  });

  it('R2: no snapshot (an old record) parses to null', () => {
    for (const x of [undefined, null, 'D minor', 3, []]) expect(parseDemoSound(x)).toBeNull();
  });

  it('R2: bad fields are dropped, not the snapshot', () => {
    expect(parseDemoSound({ key: 'H major', bpm: 9000, sound: 7, instruments: 'drums', instrumental: 'yes' })).toEqual({
      key: '',
      bpm: null,
      sound: '',
      instruments: [],
      instrumental: false,
    });
    expect(parseDemoSound({ key: 'G major', bpm: '92' })).toMatchObject({ key: 'G major', bpm: 92 });
  });

  it('R3: only the five sound fields are kept', () => {
    const s = parseDemoSound({ key: 'G major', bpm: 92, sound: 'x', instruments: [], instrumental: false, lyrics: 'secret', apiKey: 'sk-or-v1-x' });
    expect(Object.keys(s!).sort()).toEqual(['bpm', 'instrumental', 'instruments', 'key', 'sound']);
  });

  it('R4: the row line shows key and tempo, and nothing for an old demo', () => {
    expect(demoSoundLine(demoSoundOf({ key: 'D minor', bpm: 90 }))).toBe('D minor · 90\u00a0bpm');
    expect(demoSoundLine(demoSoundOf({ bpm: 120 }))).toBe('120\u00a0bpm');
    expect(demoSoundLine(demoSoundOf({ key: 'A major' }))).toBe('A major');
    expect(demoSoundLine(demoSoundOf({ sound: 'only a sound' }))).toBe('');
    expect(demoSoundLine(undefined)).toBe('');
  });
});
