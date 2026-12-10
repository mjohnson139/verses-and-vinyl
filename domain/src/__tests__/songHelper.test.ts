import { assert, property, pre } from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_ARRANGEMENT,
  MAX_LINES_PER_SECTION,
  MAX_LINE_TEXT,
  MAX_SECTION_NAME,
  MAX_SOUND,
  MAX_SECTIONS,
  MAX_TITLE,
  applyChanges,
  buildReview,
  parseProposal,
  songForModel,
  type Change,
  type ModelSong,
  type Proposal,
} from '../songHelper';
import type { Song } from '../types';
import { songArb } from './arbitraries';
import { at, counter, paperPlanets } from './fixtures';

/** The model's output: the song JSON from `songForModel`, changed by `edit`. */
function modelOutput(base: Song, edit: (s: ModelSong) => void = () => {}, summary = 'ok') {
  const s = structuredClone(songForModel(base));
  edit(s);
  return { summary, song: s };
}

function proposalOf(base: Song, edit?: (s: ModelSong) => void): Proposal {
  const r = parseProposal(modelOutput(base, edit), base, counter('p'));
  if (!r.ok) throw new Error(r.error.reason);
  return r.proposal;
}

function review(base: Song, edit?: (s: ModelSong) => void) {
  return buildReview(base, proposalOf(base, edit));
}

const keepAll = (r: { changes: Change[] }) => r.changes.map((c) => c.id);
const sec = (s: ModelSong, id: string) => s.sections.find((x) => x.id === id)!;

describe('songForModel', () => {
  it('uses short ids, ChordPro line text and the play order of first plays', () => {
    const m = songForModel(paperPlanets());
    expect(m.sections.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(m.arrangement).toEqual(['s1', 's2', 's3', 's2']);
    expect(m.sections[0]!.lines[0]).toEqual({ id: 'l1', text: '[G]Streetlights hum like a [Em]radio song' });
    expect(m).toMatchObject({ title: 'Paper Planets', key: 'G major', bpm: 92, sound: '', instrumental: false });
  });

  it('does not change the song', () => {
    const s = paperPlanets();
    const copy = structuredClone(s);
    songForModel(s);
    expect(s).toEqual(copy);
  });
});

describe('parseProposal: bad and incomplete output', () => {
  const base = paperPlanets();
  it.each([null, undefined, 'text', 7, [], {}, { song: null }, { song: { sections: 'no' } }, { song: { title: 'x' } }])(
    'returns bad_output for %j without throwing',
    (raw) => {
      const r = parseProposal(raw, base);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe('bad_output');
    },
  );

  it('falls back to the song for wrong or missing fields', () => {
    const r = parseProposal({ song: { title: 5, key: 'H flat', bpm: 'fast', instrumental: 'yes', sections: [] } }, base);
    if (!r.ok) throw new Error('should parse');
    expect(r.proposal).toMatchObject({ title: 'Paper Planets', key: 'G major', bpm: 92, instrumental: false });
    expect(r.proposal.arrangement).toEqual(['v1', 'ch', 'v2', 'ch']);
    expect(r.proposal.sections.map((s) => s.id)).toEqual(['v1', 'ch', 'v2']);
  });

  it('skips non-object sections and bad lines, and keeps what it can read', () => {
    const r = parseProposal(
      { song: { sections: [null, 4, { id: 's1', lines: [null, 3, 'Hello [Am]there', { text: 9 }] }], arrangement: ['s1', 'zzz', null, 4] } },
      base,
    );
    if (!r.ok) throw new Error('should parse');
    expect(r.proposal.arrangement).toEqual(['v1']);
    const s1 = r.proposal.sections.find((s) => s.id === 'v1')!;
    expect(s1.lines.map((l) => l.text)).toEqual(['', '', 'Hello there', '9']);
    expect(at(s1.lines[2]!.chords)).toEqual(['Am@6']);
  });

  it('cuts output to the limits', () => {
    const manySections = Array.from({ length: MAX_SECTIONS + 5 }, (_, i) => ({ ref: `n${i}`, name: `S${i}`, lines: [] }));
    const r = parseProposal(
      {
        song: {
          title: 'x'.repeat(MAX_TITLE + 20),
          sections: [{ id: 's1', lines: Array.from({ length: MAX_LINES_PER_SECTION + 10 }, (_, i) => `line ${i}`) }, ...manySections],
          arrangement: Array.from({ length: MAX_ARRANGEMENT + 10 }, () => 's1'),
        },
      },
      base,
    );
    if (!r.ok) throw new Error('should parse');
    expect(r.proposal.title).toHaveLength(MAX_TITLE);
    expect(r.proposal.sections).toHaveLength(MAX_SECTIONS);
    expect(r.proposal.sections.find((s) => s.id === 'v1')!.lines).toHaveLength(MAX_LINES_PER_SECTION);
    expect(r.proposal.arrangement).toHaveLength(MAX_ARRANGEMENT);
  });

  it('reads only chords that start with A to G and drops other brackets', () => {
    const r = proposalOf(base, (s) => {
      sec(s, 's1').lines[0]!.text = '[Intro]Hi [Dm7]you [x]there [C]';
    });
    const l = r.sections.find((x) => x.id === 'v1')!.lines[0]!;
    expect(l.text).toBe('Hi you there');
    expect(at(l.chords)).toEqual(['Dm7@3', 'C@12']);
  });

  it('does not treat an object key like "constructor" as a model id', () => {
    const r = parseProposal({ song: { sections: [{ id: 'constructor', lines: ['a'] }], arrangement: ['__proto__', 'constructor'] } }, base);
    if (!r.ok) throw new Error('should parse');
    expect(r.proposal.sections.some((s) => s.id.startsWith('new:'))).toBe(true);
  });
});

describe('buildReview', () => {
  const base = paperPlanets();

  it('finds no change when the model returns the song as given', () => {
    const r = review(base);
    expect(r.changes).toEqual([]);
    expect(applyChanges(base, r, [])).toEqual(base);
  });

  it('finds a line edit with chords', () => {
    const r = review(base, (s) => {
      sec(s, 's1').lines[0]!.text = '[G]Streetlights hum like a [C]radio';
    });
    expect(r.changes).toHaveLength(1);
    const c = r.changes[0]!;
    expect(c).toMatchObject({ type: 'edit', sectionId: 'v1' });
    if (c.type !== 'edit') return;
    expect(c.from.id).toBe('v1a');
    expect(c.to.text).toBe('Streetlights hum like a radio');
    expect(at(c.to.chords)).toEqual(['G@0', 'C@24']);
  });

  it('finds added lines and deleted lines in place', () => {
    const r = review(base, (s) => {
      const lines = sec(s, 's2').lines;
      lines.splice(1, 1); // delete "Glow-in-the-dark"
      lines.push({ id: 'x', text: 'A brand new [Am]line' });
    });
    expect(r.changes.map((c) => c.type)).toEqual(['del', 'add']);
    expect(r.merged['ch']!.map((m) => m.kind)).toEqual(['same', 'del', 'same', 'add']);
  });

  it('finds a new section in the arrangement', () => {
    const r = review(base, (s) => {
      s.sections.push({ id: 'n1', kind: 'bridge', name: 'Bridge', lines: [{ id: '', text: '[Am]Up we go' }] });
      (s.sections[s.sections.length - 1] as unknown as { ref: string }).ref = 'n1';
      s.arrangement.splice(3, 0, 'n1');
    });
    expect(r.changes).toEqual([{ id: 'c0', type: 'structure', from: ['Verse 1', 'Chorus', 'Verse 2', 'Chorus'], to: ['Verse 1', 'Chorus', 'Verse 2', 'Bridge', 'Chorus'] }]);
  });

  it('finds a repeated chorus', () => {
    const r = review(base, (s) => s.arrangement.push('s2'));
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatchObject({ type: 'structure', to: ['Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Chorus'] });
  });

  it('finds a removed section', () => {
    const r = review(base, (s) => {
      s.arrangement = ['s1', 's2', 's2'];
    });
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatchObject({ type: 'structure', to: ['Verse 1', 'Chorus', 'Chorus'] });
  });

  it('finds changes to title, key, tempo and a section name', () => {
    const r = review(base, (s) => {
      s.title = 'Moon';
      s.key = 'E minor';
      s.bpm = 100;
      sec(s, 's1').name = 'First verse';
    });
    expect(r.changes.map((c) => c.type)).toEqual(['meta', 'meta', 'meta', 'rename']);
    expect(r.changes.slice(0, 3)).toEqual([
      { id: 'c0', type: 'meta', field: 'title', from: 'Paper Planets', to: 'Moon' },
      { id: 'c1', type: 'meta', field: 'key', from: 'G major', to: 'E minor' },
      { id: 'c2', type: 'meta', field: 'bpm', from: 92, to: 100 },
    ]);
  });

  it('ignores a key outside the 24 and a tempo outside 30 to 300', () => {
    const r = review(base, (s) => {
      s.key = 'Z minor';
      (s as { bpm: unknown }).bpm = 1000;
    });
    expect(r.changes).toEqual([]);
  });
});

describe('applyChanges', () => {
  const base = paperPlanets();

  it('applies every change when all are kept', () => {
    const r = review(base, (s) => {
      s.title = 'Moon';
      s.key = '';
      s.bpm = '';
      sec(s, 's1').lines[0]!.text = 'Changed [Am]line';
      sec(s, 's2').lines.splice(0, 1);
      sec(s, 's3').lines.push({ id: '', text: 'Added' });
    });
    const out = applyChanges(base, r, keepAll(r), counter('n'));
    expect(out).toMatchObject({ title: 'Moon', key: '', bpm: null });
    expect(out.sections['v1']!.lines[0]).toMatchObject({ id: 'v1a', text: 'Changed line' });
    expect(out.sections['ch']!.lines.map((l) => l.id)).toEqual(['chb', 'chc']);
    expect(out.sections['v2']!.lines.map((l) => l.text).slice(-2)).toEqual(['', 'Added']);
  });

  it('applies only the changes that are kept', () => {
    const r = review(base, (s) => {
      s.title = 'Moon';
      s.bpm = 100;
      sec(s, 's1').lines[1]!.text = 'Changed';
      sec(s, 's2').lines.splice(0, 1);
    });
    const bpm = r.changes.find((c) => c.type === 'meta' && c.field === 'bpm')!;
    const del = r.changes.find((c) => c.type === 'del')!;
    const out = applyChanges(base, r, [bpm.id, del.id], counter('n'));
    expect(out.title).toBe('Paper Planets');
    expect(out.bpm).toBe(100);
    expect(out.sections['v1']).toEqual(base.sections['v1']);
    expect(out.sections['ch']!.lines.map((l) => l.id)).toEqual(['chb', 'chc']);
  });

  it('keeps a deleted line when its change is not kept, and the structure when not kept', () => {
    const r = review(base, (s) => {
      sec(s, 's2').lines.splice(0, 1);
      s.arrangement = ['s1'];
    });
    expect(applyChanges(base, r, [])).toEqual(base);
  });

  it('adds a new section with new ids and keeps the ids of untouched items', () => {
    const r = review(base, (s) => {
      s.sections.push({ id: 'n1', kind: 'bridge', name: 'Bridge', lines: [{ id: '', text: '[Am]Up we go' }, { id: '', text: 'And on' }] });
      (s.sections[s.sections.length - 1] as unknown as { ref: string }).ref = 'n1';
      s.arrangement.splice(3, 0, 'n1');
    });
    const out = applyChanges(base, r, keepAll(r), counter('n'));
    expect(out.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch', 'v2', 'n1', 'ch']);
    expect(out.arrangement.map((o) => o.id)).toEqual(['o1', 'o2', 'o3', 'n5', 'o4']);
    const bridge = out.sections['n1']!;
    expect(bridge).toMatchObject({ id: 'n1', kind: 'bridge', name: 'Bridge' });
    expect(bridge.lines.map((l) => l.id)).toEqual(['n2', 'n4']);
    expect(bridge.lines[0]!.chords.map((c) => c.id)).toEqual(['n3']);
    expect(at(bridge.lines[0]!.chords)).toEqual(['Am@0']);
    expect(out.sections['v1']!.lines).toEqual(base.sections['v1']!.lines);
  });

  it('adds a repeated chorus as a new occurrence of the same section', () => {
    const r = review(base, (s) => s.arrangement.push('s2'));
    const out = applyChanges(base, r, keepAll(r), counter('n'));
    expect(out.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch', 'v2', 'ch', 'ch']);
    expect(out.arrangement[4]!.id).toBe('n1');
    expect(out.sections).toEqual(base.sections);
  });

  it('removes a section from the arrangement and leaves its content', () => {
    const r = review(base, (s) => {
      s.arrangement = ['s1', 's2', 's2'];
    });
    const out = applyChanges(base, r, keepAll(r));
    expect(out.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch', 'ch']);
    expect(out.sections['v2']).toEqual(base.sections['v2']);
  });

  it('gives edited lines the same id and new chord ids', () => {
    const r = review(base, (s) => {
      sec(s, 's1').lines[0]!.text = '[D]New words';
    });
    const out = applyChanges(base, r, keepAll(r), counter('n'));
    expect(out.sections['v1']!.lines[0]).toEqual({ id: 'v1a', text: 'New words', chords: [{ id: 'n1', symbol: 'D', offset: 0 }] });
    expect(out.sections['v1']!.lines[1]).toBe(base.sections['v1']!.lines[1]);
  });

  it('leaves a section with one blank line when every line is deleted', () => {
    const r = review(base, (s) => {
      sec(s, 's1').lines = [];
    });
    const out = applyChanges(base, r, keepAll(r), counter('n'));
    expect(out.sections['v1']!.lines).toEqual([{ id: 'n1', text: '', chords: [] }]);
  });

  it('never changes its inputs', () => {
    const r = review(base, (s) => {
      s.title = 'Moon';
      sec(s, 's1').lines[0]!.text = 'x';
      s.arrangement.push('s1');
    });
    const baseCopy = structuredClone(base);
    const reviewCopy = structuredClone(r);
    applyChanges(base, r, keepAll(r), counter('n'));
    expect(base).toEqual(baseCopy);
    expect(r).toEqual(reviewCopy);
  });
});

const hasLoneSurrogate = (s: string) => /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

describe('parseProposal: limits', () => {
  const base = paperPlanets();
  const parse = (song: Record<string, unknown>) => {
    const r = parseProposal({ song: { sections: [], ...song } }, base);
    if (!r.ok) throw new Error('should parse');
    return r.proposal;
  };

  it.each([
    ['title', MAX_TITLE, (v: string) => parse({ title: v }).title],
    ['sound', MAX_SOUND, (v: string) => parse({ sound: v }).sound],
    ['section name', MAX_SECTION_NAME, (v: string) => parse({ sections: [{ ref: 'n', name: v }] }).sections[0]!.name],
    ['line text', MAX_LINE_TEXT, (v: string) => parse({ sections: [{ id: 's1', lines: [v] }] }).sections[0]!.lines[0]!.text],
  ])('cuts the %s to its limit', (_name, max, read) => {
    expect(read('x'.repeat(max + 50))).toHaveLength(max);
    expect(read('y'.repeat(max))).toHaveLength(max);
  });

  it.each([
    ['title', MAX_TITLE, (v: string) => parse({ title: v }).title],
    ['sound', MAX_SOUND, (v: string) => parse({ sound: v }).sound],
    ['section name', MAX_SECTION_NAME, (v: string) => parse({ sections: [{ ref: 'n', name: v }] }).sections[0]!.name],
    ['line text', MAX_LINE_TEXT, (v: string) => parse({ sections: [{ id: 's1', lines: [v] }] }).sections[0]!.lines[0]!.text],
  ])('does not split an emoji at the %s limit', (_name, max, read) => {
    const out = read('x'.repeat(max - 1) + '\u{1F600}tail');
    expect(hasLoneSurrogate(out)).toBe(false);
    expect(out).toBe('x'.repeat(max - 1));
  });

  it('reads at most 1000 characters of a ChordPro line, fast', () => {
    const start = Date.now();
    const p = parse({ sections: [{ id: 's1', lines: ['[A]'.repeat(200_000) + 'tail'] }] });
    const line = p.sections[0]!.lines[0]!;
    expect(Date.now() - start).toBeLessThan(1000);
    expect(line.text).toBe('[');
    expect(line.chords).toHaveLength(1);
    expect(line.chords[0]!.offset).toBe(0);
  });

  it('never throws on a null-prototype object or a BigInt', () => {
    const bare = Object.assign(Object.create(null), { sections: [Object.assign(Object.create(null), { ref: 'n', name: Object.create(null) })] });
    for (const raw of [bare, { song: bare }, { song: { sections: [], bpm: BigInt(90) } }]) {
      const r = parseProposal(raw, base);
      expect(r.ok === false || r.ok === true).toBe(true);
    }
    const r = parseProposal(bare, base);
    expect(r).toEqual({ ok: false, error: { code: 'bad_output', reason: 'unreadable output' } });
  });
});

describe('song helper: sections and kept changes', () => {
  const base = paperPlanets();
  const ids = (s: Song) => new Set(Object.values(s.sections).flatMap((x) => x.lines.map((l) => l.id)));

  it('gives a kept add in an existing section an id that is not in the song', () => {
    const r = review(base, (s) => {
      sec(s, 's1').lines.push({ id: '', text: 'Added' });
    });
    const out = applyChanges(base, r, keepAll(r), counter('n'));
    const added = out.sections['v1']!.lines.at(-1)!;
    expect(added.text).toBe('Added');
    expect(ids(base).has(added.id)).toBe(false);
  });

  it('keeps the lines of a section the model dropped but still plays', () => {
    const p = proposalOf(base, (s) => {
      s.sections = s.sections.filter((x) => x.id !== 's2');
    });
    expect(p.sections.find((x) => x.id === 'ch')!.lines.map((l) => l.id)).toEqual(['cha', 'chb', 'chc']);
    expect(buildReview(base, p).changes).toEqual([]);
  });

  it('does not send a section that is not in the arrangement', () => {
    const song = structuredClone(base);
    song.sections['x'] = { id: 'x', kind: 'bridge', name: 'Unused', lines: [{ id: 'xa', text: 'hidden', chords: [] }] };
    const m = songForModel(song);
    expect(m.sections.map((s) => s.name)).not.toContain('Unused');
    expect(JSON.stringify(m)).not.toContain('hidden');
  });

  it('applies a kept rename alone', () => {
    const r = review(base, (s) => {
      sec(s, 's1').name = 'Opening';
      sec(s, 's1').lines[0]!.text = 'Changed';
      s.arrangement = ['s1'];
    });
    const rename = r.changes.find((c) => c.type === 'rename')!;
    const out = applyChanges(base, r, [rename.id], counter('n'));
    expect(out.sections['v1']).toEqual({ ...base.sections['v1'], name: 'Opening' });
    expect(out.arrangement).toEqual(base.arrangement);
  });

  it('applies a kept structure change alone', () => {
    const r = review(base, (s) => {
      sec(s, 's1').name = 'Opening';
      s.arrangement = ['s1', 's2'];
    });
    const structure = r.changes.find((c) => c.type === 'structure')!;
    const out = applyChanges(base, r, [structure.id], counter('n'));
    expect(out.arrangement.map((o) => o.sectionId)).toEqual(['v1', 'ch']);
    expect(out.sections['v1']).toEqual(base.sections['v1']);
  });

  it('reads a line moved to another section as a delete plus an add', () => {
    const r = review(base, (s) => {
      const [moved] = sec(s, 's1').lines.splice(0, 1);
      sec(s, 's2').lines.push(moved!);
    });
    expect(r.changes.map((c) => c.type).sort()).toEqual(['add', 'del']);
    const del = r.changes.find((c) => c.type === 'del')!;
    const add = r.changes.find((c) => c.type === 'add')!;
    expect(del).toMatchObject({ sectionId: 'v1' });
    expect(add).toMatchObject({ sectionId: 'ch' });
  });
});

describe('properties', () => {
  it('a song sent to the model and read back has no changes', () => {
    assert(
      property(songArb, (song) => {
        // A section with no lines gets one blank line, and the prototype trims a line's trailing spaces and cuts it at 200 characters, so those lines do change.
        pre(Object.values(song.sections).every((s) => s.lines.length > 0 && s.lines.every((l) => l.text === l.text.trimEnd() && l.text.length <= 200)));
        const parsed = parseProposal(songForModel(song), song, counter('p'));
        if (!parsed.ok) throw new Error(parsed.error.reason);
        const rev = buildReview(song, parsed.proposal);
        expect(rev.changes).toEqual([]);
        expect(applyChanges(song, rev, keepAll(rev), counter('n'))).toEqual(song);
      }),
      { numRuns: 300 },
    );
  });

  it('parseProposal never throws on any JSON value', () => {
    assert(
      property(songArb, (song) => {
        const m = songForModel(song);
        for (const raw of [null, 1, 'a', [m], { song: m.sections }, { song: { ...m, sections: m.sections.map(() => 5) } }]) {
          expect(() => parseProposal(raw, song)).not.toThrow();
        }
      }),
      { numRuns: 100 },
    );
  });
});
