import { describe, expect, it } from 'vitest';
import { chordsUsed, soundBrief, soundPrompt } from '../sound';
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
