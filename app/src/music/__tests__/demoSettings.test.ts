import { createSong, demoSoundChanges, demoSoundOf } from '@verses-and-vinyl/domain';
import type { Band, Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { applyDemoSound, picksBandAgain } from '../demoSettings';
import { record, startHistory, undo } from '../../editor/history';

describe('use a demo\'s settings again (#210)', () => {
  const song: Song = { ...createSong(1, () => 's1'), key: 'G major', bpm: 92, sound: 'warm folk', players: [{ instrument: 'nylon guitar', name: 'Nava' }], instrumental: false };
  const demo = demoSoundOf({ key: 'D minor', bpm: 72, sound: 'dusty soul', players: [{ instrument: 'cello', qualities: 'warm, low' }, { instrument: 'brushed drums' }], instrumental: true }, []);

  it('R7: the song gets all five settings of the demo', () => {
    const next = applyDemoSound(song, demo);
    expect(demoSoundChanges(demoSoundOf(next, []), demo)).toEqual([]);
    expect(next.title).toBe(song.title);
    expect(next.sections).toBe(song.sections);
  });

  it('R7: one Undo puts all five old settings back', () => {
    let h = startHistory(song);
    h = record(h, applyDemoSound(h.present, demo), 'demo-settings:1');
    expect(h.present.key).toBe('D minor');
    h = undo(h);
    expect(h.present).toBe(song);
  });

  it('R7: a demo with no key or tempo clears them', () => {
    const next = applyDemoSound(song, demoSoundOf({}, []));
    expect(next.key).toBe('');
    expect(next.bpm ?? null).toBeNull();
    expect(next.sound ?? '').toBe('');
    expect(next.players ?? []).toEqual([]);
  });

  it('epic #211: the players come back with their qualities, and give the same prompts', () => {
    const next = applyDemoSound(song, demo);
    expect(next.players).toEqual([{ instrument: 'cello', qualities: 'warm, low' }, { instrument: 'brushed drums' }]);
  });

  it('epic #211: a song keeps its band when the band still plays what the demo saved', () => {
    const band: Band = { id: 'b1', name: 'The Porch', players: [{ instrument: 'cello', qualities: 'warm, low', name: 'Kit' }, { instrument: 'brushed drums' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
    const banded: Song = { ...song, bandId: 'b1' };
    const next = applyDemoSound(banded, demo, [band]);
    expect(next.bandId).toBe('b1');
    expect(next.players).toEqual(song.players);
  });

  it('epic #211: a song leaves its band when the band plays something else, so it plays what the demo saved', () => {
    const band: Band = { id: 'b1', name: 'The Porch', players: [{ instrument: 'banjo' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
    const next = applyDemoSound({ ...song, bandId: 'b1' }, demo, [band]);
    expect(next).not.toHaveProperty('bandId');
    expect(demoSoundChanges(demoSoundOf(next, []), demo)).toEqual([]);
  });

  describe('#216: the demo keeps a copy of its band', () => {
    const porch: Band = { id: 'b1', name: 'The Porch', players: [{ instrument: 'cello', qualities: 'warm, low', name: 'Kit' }, { instrument: 'brushed drums', name: 'Ray' }], createdAt: 1, updatedAt: 1, schemaVersion: 1 };
    const banded = demoSoundOf({ ...song, bandId: 'b1', players: porch.players, key: 'D minor' }, [porch]);

    it('R6: the song picks the band again when it still exists and plays the same', () => {
      const next = applyDemoSound(song, banded, [porch]);
      expect(next.bandId).toBe('b1');
      expect(next.players).toEqual(song.players);
    });

    it('R6: a band changed since: the song gets the copy\'s players as its own, with their names', () => {
      const edited: Band = { ...porch, players: [{ instrument: 'banjo' }] };
      const next = applyDemoSound({ ...song, bandId: 'b1' }, banded, [edited]);
      expect(next).not.toHaveProperty('bandId');
      expect(next.players).toEqual(porch.players);
      expect(demoSoundChanges(demoSoundOf(next, []), banded)).toEqual([]);
    });

    it('R6: a song on another band switches to the demo\'s band', () => {
      const other: Band = { ...porch, id: 'b2', name: 'Loft', players: [{ instrument: 'banjo' }] };
      const next = applyDemoSound({ ...song, bandId: 'b2' }, banded, [porch, other]);
      expect(next.bandId).toBe('b1');
    });

    it('R6: the demo\'s band changed, but the song\'s other band plays the same: the song keeps it', () => {
      const edited: Band = { ...porch, players: [{ instrument: 'banjo' }] };
      const twin: Band = { ...porch, id: 'b2', name: 'Twin' };
      const next = applyDemoSound({ ...song, bandId: 'b2' }, banded, [edited, twin]);
      expect(next.bandId).toBe('b2');
    });

    it('R6: Use these settings is offered when only the band to pick again differs', () => {
      const twin: Band = { ...porch, id: 'b2', name: 'Twin' };
      expect(picksBandAgain({ bandId: 'b2' }, banded, [porch, twin])).toBe(true);
      expect(picksBandAgain({ bandId: 'b1' }, banded, [porch, twin])).toBe(false);
      expect(picksBandAgain({ bandId: 'b2' }, banded, [twin])).toBe(false);
    });

    it('R6: a deleted band: the song gets the copy\'s players as its own', () => {
      const next = applyDemoSound(song, banded, []);
      expect(next).not.toHaveProperty('bandId');
      expect(next.players).toEqual(porch.players);
    });
  });
});
