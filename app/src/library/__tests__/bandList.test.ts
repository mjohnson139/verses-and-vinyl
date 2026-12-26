import { describe, expect, it } from 'vitest';
import { bandCountLabel, deleteQuestion, playersLine, usedLabel } from '../bandList';

describe('the words of the Bands view (#215)', () => {
  it('counts bands and songs', () => {
    expect([0, 1, 3].map(bandCountLabel)).toEqual(['No bands yet', '1 band', '3 bands']);
    expect([0, 1, 2].map(usedLabel)).toEqual(['Used in 0 songs', 'Used in 1 song', 'Used in 2 songs']);
  });

  it('lists the instruments in order, never the names', () => {
    expect(playersLine({ players: [{ instrument: 'nylon guitar', name: 'Nava' }, { instrument: ' ' }, { instrument: 'brushed drums' }] })).toBe('nylon guitar, brushed drums');
    expect(playersLine({ players: [] })).toBe('No players yet');
  });

  it('asks before a delete, with the number of songs', () => {
    expect(deleteQuestion('The Porch', 2)).toBe('Delete The Porch? 2 songs keep its players as their own.');
    expect(deleteQuestion('The Porch', 1)).toBe('Delete The Porch? 1 song keeps its players as its own.');
    expect(deleteQuestion('The Porch', 0)).toBe('Delete The Porch? No song uses it.');
  });
});
