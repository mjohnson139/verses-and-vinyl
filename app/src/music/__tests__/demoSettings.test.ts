import { createSong, demoSoundChanges, demoSoundOf } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { applyDemoSound } from '../demoSettings';
import { record, startHistory, undo } from '../../editor/history';

describe('use a demo\'s settings again (#210)', () => {
  const song: Song = { ...createSong(1, () => 's1'), key: 'G major', bpm: 92, sound: 'warm folk', instruments: ['nylon guitar'], instrumental: false };
  const demo = demoSoundOf({ key: 'D minor', bpm: 72, sound: 'dusty soul', instruments: ['cello', 'brushed drums'], instrumental: true });

  it('R7: the song gets all five settings of the demo', () => {
    const next = applyDemoSound(song, demo);
    expect(demoSoundChanges(demoSoundOf(next), demo)).toEqual([]);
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
    const next = applyDemoSound(song, demoSoundOf({}));
    expect(next.key).toBe('');
    expect(next.bpm ?? null).toBeNull();
    expect(next.sound ?? '').toBe('');
    expect(next.instruments ?? []).toEqual([]);
  });
});
