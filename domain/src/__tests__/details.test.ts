import { describe, expect, it } from 'vitest';
import { KEYS, NOTES, bpmTag, cleanBpm, isKey, keyTag, parseKey, setBpm, setKey, typeBpm } from '../details';
import { paperPlanets } from './fixtures';

describe('KEYS', () => {
  it('has the 24 keys, majors then minors', () => {
    expect(NOTES).toHaveLength(12);
    expect(KEYS).toHaveLength(24);
    expect(KEYS[0]).toBe('C major');
    expect(KEYS[11]).toBe('B major');
    expect(KEYS[12]).toBe('C minor');
    expect(KEYS[23]).toBe('B minor');
    expect(KEYS[7]).toBe('G major');
  });
});

describe('isKey and parseKey', () => {
  it('accepts only exact keys', () => {
    expect(isKey('G major')).toBe(true);
    expect(isKey('Bb minor')).toBe(true);
    expect(isKey('g major')).toBe(false);
    expect(isKey('')).toBe(false);
    expect(isKey(7)).toBe(false);
    expect(isKey(undefined)).toBe(false);
  });

  it('splits a key into tonic and mode', () => {
    expect(parseKey('C# minor')).toEqual({ tonic: 'C#', mode: 'minor' });
    expect(parseKey('Bb major')).toEqual({ tonic: 'Bb', mode: 'major' });
    expect(parseKey('')).toBeNull();
    expect(parseKey(undefined)).toBeNull();
    expect(parseKey('H major')).toBeNull();
  });
});

describe('cleanBpm', () => {
  it('rounds to a whole bpm from 30 to 300', () => {
    expect(cleanBpm(96)).toBe(96);
    expect(cleanBpm('96')).toBe(96);
    expect(cleanBpm(' 96 ')).toBe(96);
    expect(cleanBpm('95.6')).toBe(96);
    expect(cleanBpm(30)).toBe(30);
    expect(cleanBpm(300)).toBe(300);
    expect(cleanBpm(29.5)).toBe(30);
  });

  it('gives null for anything else', () => {
    for (const v of ['', 'abc', 0, 12, 301, 29.4, null, undefined, NaN]) expect(cleanBpm(v)).toBeNull();
  });
});

describe('setKey', () => {
  it('sets and clears the key without stamping updatedAt', () => {
    const s = paperPlanets();
    const withKey = setKey(s, 'A minor');
    expect(withKey.key).toBe('A minor');
    expect(withKey.updatedAt).toBe(s.updatedAt);
    expect(s.key).not.toBe('A minor');
    expect(setKey(withKey, '').key).toBe('');
    expect(setKey(withKey, 'H major').key).toBe('');
  });

  it('returns the same song when nothing changes', () => {
    const s = setKey(paperPlanets(), 'A minor');
    expect(setKey(s, 'A minor')).toBe(s);
    const none = setKey(s, '');
    expect(setKey(none, '')).toBe(none);
    expect(setKey(none, 'nonsense')).toBe(none);
  });
});

describe('setBpm', () => {
  it('sets from text or a number, and clears when invalid', () => {
    const s = paperPlanets();
    const set = setBpm(s, '96');
    expect(set.bpm).toBe(96);
    expect(set.updatedAt).toBe(s.updatedAt);
    expect(setBpm(s, 120).bpm).toBe(120);
    expect(setBpm(set, '12').bpm).toBeNull();
    expect(setBpm(set, '').bpm).toBeNull();
  });

  it('returns the same song when nothing changes', () => {
    const set = setBpm(paperPlanets(), '96');
    expect(setBpm(set, 96)).toBe(set);
    const cleared = setBpm(set, '');
    expect(setBpm(cleared, 'abc')).toBe(cleared);
  });
});

describe('tags', () => {
  it('writes the key and tempo, or nothing when unset', () => {
    expect(keyTag({ key: 'G major' })).toBe('Key of G major');
    expect(keyTag({ key: '' })).toBe('');
    expect(keyTag({})).toBe('');
    expect(bpmTag({ bpm: 96 })).toBe('96 bpm');
    expect(bpmTag({ bpm: null })).toBe('');
    expect(bpmTag({ bpm: 0 })).toBe('');
    expect(bpmTag({})).toBe('');
  });
});

describe('typeBpm', () => {
  const at = (bpm: number | null) => ({ bpm });
  it('sets a valid tempo', () => expect(typeBpm(at(null), '96').bpm).toBe(96));
  it('keeps the stored tempo while the field is half-typed or invalid', () => {
    const s = at(120);
    expect(typeBpm(s, '12')).toBe(s);
    expect(typeBpm(s, 'abc')).toBe(s);
    expect(typeBpm(s, '400')).toBe(s);
  });
  it('clears on an empty field', () => {
    expect(typeBpm(at(120), '').bpm).toBeNull();
    expect(typeBpm(at(120), '  ').bpm).toBeNull();
  });
  it('returns the same object when unchanged', () => {
    const s = at(96);
    expect(typeBpm(s, '96')).toBe(s);
  });
});

describe('cleanBpm parity with the prototype', () => {
  it('parses what +v parses', () => expect(cleanBpm('0x60')).toBe(96));
});
