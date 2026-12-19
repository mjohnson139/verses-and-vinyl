import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Song } from '@verses-and-vinyl/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LYRIA_MODELS, priceText, sniffAudio } from '../lyria';
import { MUSIC_MODELS } from '../../helper/settings';
import { chordsInOrder, makeTestDemo, parseChord, TEST_MODEL, wavSeconds } from '../testDemo';

// #229, epic #168 R12: the free test demo is made on the device, with no request.
const sample = (name: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', `${name}.json`), 'utf8')) as Song;
const SAMPLES = ['night-bus-home', 'paper-boats', 'porch-light-waltz'];

const bare: Song = { id: 's', title: '', sections: {}, arrangement: [], updatedAt: 0, schemaVersion: 1 };

afterEach(() => vi.unstubAllGlobals());

describe('makeTestDemo (R12)', () => {
  it.each(SAMPLES)('makes a 15 to 25 second WAV of %s and calls fetch 0 times', (name) => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const song = sample(name);
    const bytes = makeTestDemo(song);
    expect(sniffAudio(bytes)).toEqual({ mime: 'audio/wav', ext: 'wav' });
    expect(bytes.length).toBeGreaterThan(1024);
    const s = wavSeconds(bytes);
    expect(s).toBeGreaterThanOrEqual(15);
    expect(s).toBeLessThanOrEqual(25);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(chordsInOrder(song).length).toBeGreaterThan(0);
  });

  it('is not silent and does not clip', () => {
    const bytes = makeTestDemo(sample('paper-boats'));
    const v = new DataView(bytes.buffer);
    let peak = 0;
    for (let i = 44; i < bytes.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
    expect(peak).toBeGreaterThan(10000);
    expect(peak).toBeLessThan(32767);
  });

  it('gives the same bytes for the same song, and different bytes for different chords', () => {
    const a = makeTestDemo(sample('paper-boats'));
    expect(makeTestDemo(sample('paper-boats'))).toEqual(a);
    expect(makeTestDemo(sample('night-bus-home'))).not.toEqual(a);
  });

  it('works with no chords, no key and no tempo', () => {
    expect(chordsInOrder(bare)).toEqual([
      { root: 0, minor: false },
      { root: 7, minor: false },
      { root: 9, minor: true },
      { root: 5, minor: false },
    ]);
    expect(wavSeconds(makeTestDemo(bare))).toBeGreaterThanOrEqual(15);
    expect(chordsInOrder({ ...bare, key: 'A minor' })[0]).toEqual({ root: 9, minor: true });
  });

  it('keeps a fast or slow tempo inside 15 to 25 seconds', () => {
    for (const bpm of [1, 40, 60, 200, 400]) {
      const s = wavSeconds(makeTestDemo({ ...bare, bpm }));
      expect(s).toBeGreaterThanOrEqual(15);
      expect(s).toBeLessThanOrEqual(25);
    }
  });
});

describe('parseChord', () => {
  it.each([
    ['C', 0, false],
    ['Am', 9, true],
    ['F#m7', 6, true],
    ['Bbmaj7', 10, false],
    ['Db', 1, false],
    ['G/B', 7, false],
    ['Cmin', 0, true],
    ['Dsus4', 2, false],
    ['Ebm/Gb', 3, true],
  ])('%s', (sym, root, minor) => expect(parseChord(sym)).toEqual({ root, minor }));

  it('returns null for text that is not a chord', () => {
    expect(parseChord('N.C.')).toBeNull();
    expect(parseChord('')).toBeNull();
    expect(parseChord('x')).toBeNull();
  });
});

describe('the Test sample row (R5)', () => {
  it('is in the picker and in settings, and shows Free', () => {
    const row = LYRIA_MODELS.find((m) => m.id === TEST_MODEL);
    expect(row?.price).toBe(0);
    expect(priceText(0)).toBe('Free');
    expect(priceText(0.08)).toBe('$0.08');
    expect(MUSIC_MODELS).toContain(TEST_MODEL);
    expect(LYRIA_MODELS.map((m) => m.id)).toEqual([...MUSIC_MODELS]);
  });
});
