import { describe, expect, it } from 'vitest';
import {
  SOUND_MAX, chordsUsed, demoPrompt, flowMusicText, instrumentsUsed, setInstrumental, setSound, soundBrief, soundPrompt,
} from '../sound';
import { INSTRUMENT_MAX, PLAYERS_MAX, setPlayers } from '../bands';
import type { Player } from '../types';

const ps = (...xs: string[]): Player[] => xs.map((instrument) => ({ instrument }));
import { toLyrics } from '../export';
import { paperPlanets } from './fixtures';

describe('soundPrompt', () => {
  it('describes the song from its tempo, key, chords and sections when no sound is typed', () => {
    const song = { ...paperPlanets(), key: 'G major', bpm: 115 };
    const p = soundPrompt(song);
    expect(p).toContain('upbeat, driving rhythm');
    expect(p).toContain('warm and uplifting');
    expect(p).toContain('verses that build into a big anthemic chorus');
    expect(p).toContain('lead vocals');
    expect(p.endsWith('key of G major, 115 bpm')).toBe(true);
  });

  it('turns moody in a minor key and slow at a low tempo', () => {
    const p = soundPrompt({ ...paperPlanets(), key: 'A minor', bpm: 64 });
    expect(p).toContain('slow, spacious ballad');
    expect(p).toContain('moody and bittersweet');
  });

  it('uses the typed sound first, and says instrumental', () => {
    const p = soundPrompt({ ...paperPlanets(), sound: '  dreamy  synth pop ', instrumental: true, key: '', bpm: null });
    expect(p).toBe('dreamy synth pop, instrumental, no vocals');
  });

  it('works for a song with no key, tempo or chords', () => {
    const song = paperPlanets();
    for (const s of Object.values(song.sections)) for (const l of s.lines) l.chords = [];
    const p = soundPrompt({ ...song, key: '', bpm: null });
    expect(p).toContain('mid-tempo groove');
    expect(p).not.toContain('bpm');
    expect(p).not.toContain(', ,');
  });
});

describe('soundBrief', () => {
  it('spells out every setting, then the prompt', () => {
    const song = { ...paperPlanets(), key: 'G major', bpm: 115 };
    const b = soundBrief(song).split('\n');
    expect(b[0]).toBe('Song: Paper Planets');
    expect(b).toContain('Vocals: sung lyrics');
    expect(b).toContain('Tempo: 115 bpm');
    expect(b).toContain('Key: G major');
    expect(b).toContain('Structure: Verse 1 → Chorus → Verse 2 → Chorus');
    expect(b).toContain(`Chords: ${chordsUsed(song).join(' ')}`);
    expect(b[b.length - 1]).toBe(`Prompt: ${soundPrompt(song)}`);
  });
});

describe('setSound and setInstrumental', () => {
  it('sets the sound, keeps spaces while typing, and cuts at 1000 characters', () => {
    const song = paperPlanets();
    expect(setSound(song, 'soft hand drum ').sound).toBe('soft hand drum ');
    expect(setSound(song, 'x'.repeat(1100)).sound).toHaveLength(SOUND_MAX);
  });

  it('returns the same song when nothing changes', () => {
    const song = { ...paperPlanets(), sound: 'drone', instrumental: false };
    expect(setSound(song, 'drone')).toBe(song);
    expect(setSound({ ...song, sound: undefined }, '')).toEqual({ ...song, sound: undefined });
    expect(setInstrumental(song, false)).toBe(song);
    expect(setInstrumental({ ...song, instrumental: undefined }, false).instrumental).toBeUndefined();
  });

  it('turns Instrumental on, and the prompt says so', () => {
    const song = setInstrumental({ ...paperPlanets(), sound: 'gentle chant' }, true);
    expect(song.instrumental).toBe(true);
    expect(soundPrompt(song)).toContain('instrumental, no vocals');
  });
});

describe('players', () => {
  it('setPlayers keeps typing as typed, cuts the list and each prompt, and clears on an empty list', () => {
    const song = paperPlanets();
    const typing = setPlayers(song, [{ instrument: 'nylon guitar ' }, { instrument: '' }]);
    expect(typing.players).toEqual(ps('nylon guitar ', ''));
    expect(setPlayers(typing, ps('nylon guitar ', ''))).toBe(typing);
    const long = setPlayers(song, Array.from({ length: 12 }, () => ({ instrument: 'x'.repeat(200) })));
    expect(long.players).toHaveLength(PLAYERS_MAX);
    expect(long.players!.every((x) => x.instrument.length === INSTRUMENT_MAX)).toBe(true);
    const cleared = setPlayers(typing, []);
    expect('players' in cleared).toBe(false);
    expect(setPlayers(song, [])).toBe(song);
  });

  it('instrumentsUsed trims, folds spaces, skips blank rows and adds the qualities in brackets', () => {
    expect(instrumentsUsed({ players: ps('  brushed   drums ', '', '   ', 'upright bass') })).toEqual(['brushed drums', 'upright bass']);
    expect(instrumentsUsed({ players: [{ instrument: 'nylon guitar', qualities: ' warm,  behind the beat ', name: 'Nava' }] })).toEqual(['nylon guitar (warm, behind the beat)']);
    expect(instrumentsUsed({ players: [{ instrument: ' ', qualities: 'warm' }] })).toEqual([]);
    expect(instrumentsUsed({})).toEqual([]);
  });

  it('the prompt uses the players in place of the band the rules pick', () => {
    const base = { ...paperPlanets(), key: 'G major', bpm: 115 };
    const auto = soundPrompt(base);
    expect(auto).toContain('bright electric guitars');
    const p = soundPrompt({ ...base, players: ps('fingerpicked nylon guitar', 'brushed drums, light') });
    expect(p).toContain('fingerpicked nylon guitar, brushed drums, light');
    expect(p).not.toContain('bright electric guitars');
    expect(p).toContain('upbeat, driving rhythm');
    expect(p.endsWith('key of G major, 115 bpm')).toBe(true);
  });

  it('the prompt adds the players after a typed sound', () => {
    const p = soundPrompt({ ...paperPlanets(), sound: 'dreamy synth pop', players: ps('analog pads'), key: '', bpm: null });
    expect(p).toBe('dreamy synth pop, analog pads');
  });

  it('the brief lists the band (R7)', () => {
    const b = soundBrief({ ...paperPlanets(), players: ps('upright bass', '', 'brushed drums') }).split('\n');
    expect(b).toContain('Band: upright bass; brushed drums');
    expect(b.some((l) => l.startsWith('Instruments'))).toBe(false);
  });
});

describe('flowMusicText', () => {
  it('gives the sound prompt, then the lyrics with section labels', () => {
    const song = { ...paperPlanets(), key: 'G major', bpm: 96, players: ps('nylon guitar') };
    const t = flowMusicText(song);
    expect(t).toBe(`Sound: ${soundPrompt(song)}\n\nLyrics:\n${toLyrics(song)}`);
    expect(t).toContain('nylon guitar');
    expect(t).toMatch(/\n\[[^\]]+\]\n/);
  });

  it('leaves the lyrics out of an instrumental song', () => {
    const song = { ...paperPlanets(), instrumental: true };
    expect(flowMusicText(song)).toBe(`Sound: ${soundPrompt(song)}`);
  });

  it('gives the prompt only for a song with no words', () => {
    const song = paperPlanets();
    for (const s of Object.values(song.sections)) for (const l of s.lines) l.text = '';
    expect(flowMusicText(song)).toBe(`Sound: ${soundPrompt(song)}`);
  });
});

describe('demoPrompt (R4)', () => {
  const full = () => ({ ...paperPlanets(), key: 'G major', bpm: 96, sound: 'warm folk', players: ps('nylon guitar', 'brushed drums') });

  it('carries the style, instruments, tempo, key, structure and the lyrics with section labels in play order', () => {
    const song = full();
    const p = demoPrompt(song);
    expect(p).toContain('called "Paper Planets"');
    expect(p).toContain(`Style: ${soundPrompt(song)}.`);
    expect(p).toContain('Instruments: nylon guitar; brushed drums.');
    expect(p).toContain('Tempo: 96 BPM.');
    expect(p).toContain('Key: G major.');
    const names = song.arrangement.map((o) => song.sections[o.sectionId]!.name);
    expect(p).toContain(`Structure: ${names.join(', ')}.`);
    expect(p.endsWith(toLyrics(song))).toBe(true);
    expect(p).not.toContain('Instrumental only');
  });

  it('leaves the lyrics out and asks for no vocals when Instrumental is on', () => {
    const song = { ...full(), instrumental: true };
    const p = demoPrompt(song);
    expect(p).toContain('Instrumental only, no vocals.');
    for (const s of Object.values(song.sections)) for (const l of s.lines) if (l.text.trim()) expect(p).not.toContain(l.text.trim());
  });

  it('works for a bare song', () => {
    const song = paperPlanets();
    for (const s of Object.values(song.sections)) for (const l of s.lines) l.text = '';
    const p = demoPrompt({ ...song, title: '', key: '', bpm: null });
    expect(p.startsWith('Make a full song demo.')).toBe(true);
    expect(p).not.toContain('Tempo');
    expect(p).not.toContain('Key:');
    expect(p).toContain('Instrumental only, no vocals.');
  });
});
