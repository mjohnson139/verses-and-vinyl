// Spike #19. Writes the two Google Docs layout samples as HTML files.
// Usage (from the repo root): node scripts/docs-layout-samples.mjs <output folder>
// No network. It loads the TypeScript domain through Vite's module loader (Vite comes with Vitest).
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
// vite comes with vitest (a root devDependency); this script has no other dependency.
import { createServer } from 'vite';

const out = process.argv[2];
if (!out) {
  console.error('Usage: node scripts/docs-layout-samples.mjs <output folder>');
  process.exit(1);
}

/** One line, with chords given as [symbol, word, extra offset] like the test fixtures; word '$end' = after the last letter. */
const line = (id, text, chords = []) => ({
  id,
  text,
  chords: chords.map(([symbol, word, k = 0], i) => ({
    id: `${id}c${i}`,
    symbol,
    offset: word === '$end' ? text.length : word ? text.indexOf(word) + k : 0,
  })),
});

const sample = {
  id: 'docs-sample',
  title: 'Long Lines & "Quotes" <test>',
  key: 'D major',
  bpm: 84,
  sections: {
    v: {
      id: 'v',
      kind: 'verse',
      name: 'Verse 1',
      lines: [
        line('v1', 'Streetlights hum like a radio song', [['D'], ['Bm', 'radio']]),
        line('v2', 'I walked all the way down the long and winding road to the old café by the river where we used to sing', [
          ['D'], ['G', 'walked'], ['A', 'winding'], ['Bm', 'café'], ['F#m7', 'river'], ['E7sus4', 'sing', 1],
        ]),
        line('v3', 'And every little thing that you ever said to me is still ringing in my ears like a bell in the night', [
          ['G'], ['D/F#', 'little'], ['Em7', 'ever'], ['A', 'ears'], ['Dmaj7', 'night', 2],
        ]),
      ],
    },
    c: {
      id: 'c',
      kind: 'chorus',
      name: 'Chorus',
      lines: [
        line('c1', 'Oh we were young and the world was ours, sing it loud, sing it now, sing it for the stars above', [
          ['G'], ['D', 'young'], ['Em', 'world'], ['C', 'loud'], ['A7', 'stars'], ['D', '$end'],
        ]),
        line('c2', 'Supercalifragilisticexpialidocious-and-then-some-more-letters-in-one-very-long-word-without-a-single-space', [
          ['G'], ['Am7', 'then'], ['D', 'very'],
        ]),
        line('c3', ''),
        line('c4', 'Café déjà vu, naïve señor, über cool 🎵 la la 🎶 oh yeah 👍 once more with feeling', [
          ['A'], ['Bbmaj7', 'déjà'], ['C/E', 'über'], ['F', '🎶'], ['G', '$end'],
        ]),
      ],
    },
  },
  arrangement: [
    { id: 'o1', sectionId: 'v' },
    { id: 'o2', sectionId: 'c' },
  ],
  updatedAt: 1,
  schemaVersion: 1,
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const domain = await server.ssrLoadModule('/domain/src/index.ts');
  await mkdir(out, { recursive: true });
  const files = {
    'docs-sample-monospace.html': domain.docsMonospaceHtml(sample),
    'docs-sample-table.html': domain.docsTableHtml(sample),
  };
  for (const [name, html] of Object.entries(files)) {
    await writeFile(join(out, name), html, 'utf8');
    console.log(`wrote ${join(out, name)} (${html.length} bytes)`);
  }
} finally {
  await server.close();
}
