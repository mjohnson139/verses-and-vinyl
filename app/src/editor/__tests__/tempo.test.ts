import { createSong } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { setTempoFromText } from '../tempo';

const song = (bpm?: number | null) => ({ ...createSong(1), bpm });

describe('setTempoFromText', () => {
  it('sets a valid tempo', () => {
    expect(setTempoFromText(song(), '96').bpm).toBe(96);
  });
  it('keeps the stored tempo for a half-typed one', () => {
    const s = song(120);
    expect(setTempoFromText(s, '12')).toBe(s);
    expect(setTempoFromText(s, 'abc')).toBe(s);
  });
  it('clears the tempo for an empty field', () => {
    expect(setTempoFromText(song(120), ' ').bpm).toBeNull();
  });
  it('is the same song when nothing changes', () => {
    const s = song(120);
    expect(setTempoFromText(s, '120')).toBe(s);
    const none = song(null);
    expect(setTempoFromText(none, '')).toBe(none);
  });
});
