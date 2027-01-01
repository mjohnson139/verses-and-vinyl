import { describe, expect, it } from 'vitest';
import { SUNO_LYRICS_MAX, SUNO_STYLE_MAX, sunoRequest } from '../suno';
import type { Song } from '../types';

const song = (over: Partial<Song> = {}, text = 'Under the porch light'): Song => ({
  id: 's', title: ' Porch ', key: 'G major', bpm: 92, sound: 'warm folk', updatedAt: 1, schemaVersion: 1,
  sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [{ id: 'l', text, chords: [] }] } },
  arrangement: [{ id: 'o', sectionId: 'v' }, { id: 'p', sectionId: 'v' }],
  ...over,
} as Song);

describe('sunoRequest (#242, R4)', () => {
  it('sends the title, the lyrics in play order, the sound, the key and the tempo', () => {
    const { request, styleCut, lyricsTooLong } = sunoRequest(song());
    expect(request).toMatchObject({ title: 'Porch', instrumental: false });
    expect(request.lyrics!.match(/Under the porch light/g)).toHaveLength(2);
    for (const w of ['warm folk', 'G major', '92']) expect(request.style).toContain(w);
    expect([styleCut, lyricsTooLong]).toEqual([false, false]);
  });
  it('an instrumental song sends no lyrics', () => {
    const { request } = sunoRequest(song({ instrumental: true }));
    expect(request.instrumental).toBe(true);
    expect(request).not.toHaveProperty('lyrics');
  });
  // The app's own limits: 600 characters of sound and 8 players of 80.
  const players = Array.from({ length: 8 }, (_, i) => ({ instrument: `guitar ${i} `.repeat(8).trim() }));
  it('cuts a long style but keeps the key and the tempo', () => {
    const { request, styleCut } = sunoRequest(song({ sound: 'dusty piano, '.repeat(45), players }));
    expect(styleCut).toBe(true);
    expect(request.style.length).toBeLessThanOrEqual(SUNO_STYLE_MAX);
    expect(request.style).toMatch(/key of G major, 92 bpm$/);
  });
  it('never cuts lyrics: it says they are too long', () => {
    const r = sunoRequest(song({}, 'la '.repeat(1700)));
    expect(r.lyricsTooLong).toBe(true);
    expect(r.request.lyrics!.length).toBeGreaterThan(SUNO_LYRICS_MAX);
  });
});
