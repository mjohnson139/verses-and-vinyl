import { describe, expect, it } from 'vitest';
import { demoSoundChanges, demoSoundLine, demoSoundOf, demoSoundParts, parseDemoSound, playersFromPrompts } from '../demoSound';

describe('demo sound snapshot (#208)', () => {
  it('R1: copies key, tempo, sound, instruments and Instrumental from the song', () => {
    const s = demoSoundOf({ key: 'D minor', bpm: 90, sound: '  dusty lo-fi soul  ', players: [{ instrument: ' nylon guitar ', name: 'Nava' }, { instrument: '' }, { instrument: 'brushed drums' }], instrumental: true }, []);
    expect(s).toEqual({ key: 'D minor', bpm: 90, sound: 'dusty lo-fi soul', instruments: ['nylon guitar', 'brushed drums'], instrumental: true });
  });

  it('R1: a song with no settings gives an empty snapshot', () => {
    expect(demoSoundOf({}, [])).toEqual({ key: '', bpm: null, sound: '', instruments: [], instrumental: false });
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

  it('R6 (#216): keeps a copy of the song\'s band, with its name and the players\' names', () => {
    const band = { id: 'b1', name: 'Night Bus', players: [{ name: 'Nava', instrument: 'cello', qualities: 'warm' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
    const s = demoSoundOf({ bandId: 'b1', players: band.players }, [band]);
    expect(s.band).toEqual({ id: 'b1', name: 'Night Bus', players: [{ name: 'Nava', instrument: 'cello', qualities: 'warm' }] });
    expect(s.instruments).toEqual(['cello (warm)']);
    // No band, or a band that is not in the list: no copy.
    expect(demoSoundOf({ players: band.players }, [band])).not.toHaveProperty('band');
    expect(demoSoundOf({ bandId: 'gone', players: band.players }, [band])).not.toHaveProperty('band');
    // A band whose players give no prompt: no copy.
    const blank = { ...band, players: [{ name: 'Nava', instrument: '' }] };
    expect(demoSoundOf({ bandId: 'b1', players: blank.players }, [blank])).not.toHaveProperty('band');
  });

  it('R6 (#216): a damaged band copy is dropped, not the snapshot; extra keys never come through', () => {
    const base = { key: 'G major', bpm: 92, sound: 'x', instruments: ['cello'], instrumental: false };
    for (const band of ['Night Bus', 7, [], { name: 'Night Bus', players: [{ instrument: 'cello' }] }, { id: '../x', name: 'N', players: [{ instrument: 'cello' }] }, { id: 'b1', name: '', players: [{ instrument: 'cello' }] }, { id: 'b1', name: 'N', players: 'cello' }, { id: 'b1', name: 'N', players: [] }]) {
      const s = parseDemoSound({ ...base, band });
      expect(s).toEqual(base);
    }
    const s = parseDemoSound({ ...base, band: { id: 'b1', name: 'N', players: [{ instrument: 'cello', apiKey: 'sk-x' }], lyrics: 'secret' } });
    expect(s!.band).toEqual({ id: 'b1', name: 'N', players: [{ instrument: 'cello' }] });
    expect(Object.keys(s!).sort()).toEqual(['band', 'bpm', 'instrumental', 'instruments', 'key', 'sound']);
  });

  it('R6 (#216): the row shows the band name, marked only when the players changed', () => {
    const band = { id: 'b1', name: 'Night Bus', players: [{ instrument: 'cello' }] };
    const base = { key: '', bpm: null, sound: '', instruments: ['cello'], instrumental: false };
    expect(demoSoundParts({ ...base, band }, { ...base, band })).toEqual([{ field: 'instruments', text: 'Night Bus', changed: false }]);
    expect(demoSoundParts({ ...base, band }, { ...base, instruments: [] })).toEqual([{ field: 'instruments', text: 'Night Bus', changed: true }]);
  });

  it('R4: the row line shows key and tempo, and nothing for an old demo', () => {
    expect(demoSoundLine(demoSoundOf({ key: 'D minor', bpm: 90 }, []))).toBe('D minor · 90\u00a0bpm');
    expect(demoSoundLine(demoSoundOf({ bpm: 120 }, []))).toBe('120\u00a0bpm');
    expect(demoSoundLine(demoSoundOf({ key: 'A major' }, []))).toBe('A major');
    expect(demoSoundLine(demoSoundOf({ sound: 'only a sound' }, []))).toBe('');
    expect(demoSoundLine(undefined)).toBe('');
  });
});

describe('what changed between demos (#209)', () => {
  const base = demoSoundOf({ key: 'G major', bpm: 92, sound: 'warm folk', players: [{ instrument: 'nylon guitar' }] }, []);

  it('R5: marks each changed field, and no unchanged field', () => {
    expect(demoSoundChanges(base, base)).toEqual([]);
    expect(demoSoundChanges({ ...base, bpm: 72 }, base)).toEqual(['bpm']);
    expect(demoSoundChanges({ ...base, key: 'D minor', sound: 'dusty soul' }, base)).toEqual(['key', 'sound']);
    expect(demoSoundChanges({ ...base, instruments: ['nylon guitar', 'cello'], instrumental: true }, base)).toEqual(['instruments', 'instrumental']);
  });

  it('R5: no marks when either demo has no snapshot', () => {
    expect(demoSoundChanges(base, null)).toEqual([]);
    expect(demoSoundChanges(undefined, base)).toEqual([]);
  });

  it('R5: the parts show key and tempo, and a word for each other change', () => {
    expect(demoSoundParts(base, base)).toEqual([
      { field: 'key', text: 'G major', changed: false },
      { field: 'bpm', text: '92\u00a0bpm', changed: false },
    ]);
    expect(demoSoundParts({ ...base, bpm: 72, sound: 'dusty soul' }, base).map((p) => [p.text, p.changed])).toEqual([
      ['G major', false],
      ['72\u00a0bpm', true],
      ['New sound', true],
    ]);
    expect(demoSoundParts({ ...base, key: '', bpm: null, instruments: [], instrumental: true }, base).map((p) => p.text)).toEqual([
      'No key',
      'No tempo',
      'No band',
      'Instrumental',
    ]);
    // The oldest demo, or one after an old demo with no snapshot, has no marks.
    expect(demoSoundParts(base, undefined).every((p) => !p.changed)).toBe(true);
    expect(demoSoundParts(undefined, base)).toEqual([]);
  });
});

describe('players and demos (epic #211)', () => {
  it('saves each player as its prompt, with qualities and never the name', () => {
    const s = demoSoundOf({ players: [{ instrument: 'cello', qualities: 'warm, low', name: 'Kit' }] }, []);
    expect(s.instruments).toEqual(['cello (warm, low)']);
    expect(JSON.stringify(s)).not.toContain('Kit');
  });

  it('playersFromPrompts gives players that make the same prompts again', () => {
    const prompts = ['cello (warm, low)', 'brushed drums', 'guitar (12 string) (bright)'];
    const players = playersFromPrompts(prompts);
    expect(players[0]).toEqual({ instrument: 'cello', qualities: 'warm, low' });
    expect(demoSoundOf({ players }, []).instruments).toEqual(prompts);
  });
});
