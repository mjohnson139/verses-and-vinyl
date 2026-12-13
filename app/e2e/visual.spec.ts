import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Layout checks against committed baselines (#73): each screen at a phone and a tablet width.
// Read e2e/README.md before you change a baseline.

const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 1024, height: 1366 },
];

// A fixed clock keeps every "Edited 2 h ago" and "just now" label the same on every run.
const NOW = Date.parse('2026-06-01T12:00:00Z');
const HOUR = 3_600_000;

const line = (id: string, text: string, chords: [string, number][]) => ({
  id,
  text,
  chords: chords.map(([symbol, offset], i) => ({ id: `${id}c${i}`, symbol, offset })),
});

function song(id: string, title: string, hoursAgo: number, key: string, bpm: number) {
  return {
    id,
    title,
    sections: {
      v: {
        id: 'v',
        kind: 'verse',
        name: 'Verse 1',
        lines: [
          line('v1', 'Paper planets on my ceiling', [['Am', 0], ['G', 6], ['C', 14]]),
          line('v2', 'Dreaming of a wider sky', [['F', 0], ['G', 12]]),
        ],
      },
      c: {
        id: 'c',
        kind: 'chorus',
        name: 'Chorus',
        lines: [line('c1', 'Hold me through the morning light', [['C', 0], ['F', 8], ['G', 20]])],
      },
    },
    arrangement: [
      { id: 'o1', sectionId: 'v' },
      { id: 'o2', sectionId: 'c' },
      { id: 'o3', sectionId: 'c' },
    ],
    key,
    bpm,
    updatedAt: NOW - hoursAgo * HOUR,
    schemaVersion: 1,
  };
}

const songs = [
  song('s1', 'Paper Planets', 2, 'C major', 96),
  song('s2', 'Harbour Song', 30, 'G major', 80),
  song('s3', 'Morning Light', 80, 'A minor', 120),
];

const files = Object.fromEntries([
  ...songs.map((s) => [`/vv/songs/${s.id}.json`, JSON.stringify(s)]),
  ['/vv/index.json', JSON.stringify(songs.map((s) => ({ id: s.id, title: s.title, updatedAt: s.updatedAt })))],
]);

// Two albums for the album screens. The other shots have none, so the library keeps its baseline.
const albumFiles = Object.fromEntries(
  [
    { id: 'a1', name: 'Road songs', color: 'violet', trackIds: ['s2', 's1'] },
    { id: 'a2', name: 'Late night', color: 'gold', trackIds: ['s3'] },
  ].map((a) => [`/vv/albums/${a.id}.json`, JSON.stringify({ ...a, updatedAt: NOW, schemaVersion: 1 })]),
);

// Each machine has its own system fonts, so text would differ by thousands of pixels between a
// cloud session and CI. Every shot uses one font file from the repo instead (fonts/README.md).
const FONT = readFileSync(join(__dirname, 'fonts', 'LiberationSans-Regular.ttf')).toString('base64');
const FONT_CSS = `@font-face { font-family: 'VV Test'; src: url(data:font/ttf;base64,${FONT}) format('truetype'); }
* { font-family: 'VV Test', 'DejaVu Sans' !important; }`;

// The build label holds the commit, so it changes on every commit.
const masks = (page: Page) => [page.getByTestId('build-label')];

// Spinning records in the sheets would move the shot, so the browser asks for reduced motion.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function open(page: Page, width: number, height: number, extra: Record<string, string> = {}) {
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => {
    // New ids pick a record colour, so the random ids repeat on every run.
    let a = 12345;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    crypto.getRandomValues = ((arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
      return arr;
    }) as typeof crypto.getRandomValues;
  });
  await page.addInitScript((seed) => {
    if (!localStorage.getItem('verses-and-vinyl:files')) {
      localStorage.setItem('verses-and-vinyl:files', JSON.stringify(seed));
    }
  }, { ...files, ...extra });
  await page.addInitScript((css) => {
    const add = () => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
    };
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  }, FONT_CSS);
  await page.goto('/');
  await expect(page.getByTestId('song-row')).toHaveCount(3);
}

/** Opens the first song. On a tablet the list stays beside it. */
async function openEditor(page: Page) {
  await page.getByTestId('song-row').first().click();
  await expect(page.getByTestId('chord-pill')).toHaveCount(11);
}

/** Sheets and popovers spring in under a second. */
const settle = (page: Page) => page.waitForTimeout(900);

async function shot(page: Page, name: string) {
  await settle(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    animations: 'disabled',
    caret: 'hide',
    mask: masks(page),
  });
}

// The baselines come from CI's Linux runner; other machines draw text a little differently.
// Run them elsewhere with VISUAL=1 (app/e2e/README.md).
test.skip(!process.env.CI && !process.env.VISUAL, 'visual baselines run in CI (set VISUAL=1 to run here)');

for (const { name, width, height } of sizes) {
  test.describe(`at ${name} width`, () => {
    test.beforeEach(async ({ page }) => open(page, width, height));

    test('library', async ({ page }) => {
      await shot(page, `library-${name}`);
    });

    test('library menu', async ({ page }) => {
      await page.getByTestId('menu').click();
      await expect(page.getByTestId('backup')).toBeVisible();
      await shot(page, `menu-${name}`);
    });

    test('editor in Lyrics mode', async ({ page }) => {
      await openEditor(page);
      await shot(page, `editor-lyrics-${name}`);
    });

    test('editor in Chords mode', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('mode-chords').click();
      await expect(page.getByTestId('chord-hint')).toBeVisible();
      await shot(page, `editor-chords-${name}`);
    });

    test('Key and tempo sheet', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('key-tag').click();
      await expect(page.getByTestId('details-sheet')).toBeVisible();
      await shot(page, `sheet-details-${name}`);
    });

    test('Arrange sheet', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('section-more').nth(1).click();
      await expect(page.getByTestId('arrange-row')).toHaveCount(3);
      await shot(page, `sheet-arrange-${name}`);
    });

    test('History sheet', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('history').click();
      await page.getByTestId('version-name').fill('First draft');
      await page.getByTestId('version-save').click();
      await expect(page.getByTestId('version-row')).toHaveCount(2);
      // The "Version saved" toast leaves by itself; the shot waits for it.
      await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 10_000 });
      await shot(page, `sheet-history-${name}`);
    });

    test('Export sheet', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('export').click();
      await expect(page.getByTestId('export-sheet')).toBeVisible();
      await shot(page, `sheet-export-${name}`);
    });

    test('chord picker', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('mode-chords').click();
      const chordLine = page.getByTestId('chord-line').nth(1);
      // Tap the "r" of "wider" on the second line, where the browser drew it.
      const at = await chordLine.evaluate((el, n) => {
        const range = document.createRange();
        range.setStart(el.firstChild as Text, n);
        range.setEnd(el.firstChild as Text, n + 1);
        const r = range.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 };
      }, 17);
      await chordLine.click({ position: at });
      await expect(page.getByTestId('chord-picker')).toBeVisible();
      await shot(page, `popover-picker-${name}`);
    });

    test('chord edit sheet', async ({ page }) => {
      await openEditor(page);
      await page.getByTestId('mode-chords').click();
      await page.getByTestId('chord-pill').nth(1).click();
      await expect(page.getByTestId('chord-edit')).toBeVisible();
      await shot(page, `sheet-chord-edit-${name}`);
    });

    // The Ask sheet (epic #137, #148). The helper is on: a key in the key store and the switch in settings.
    test.describe('with the helper on', () => {
      test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
          const g = globalThis as unknown as { __VV_E2E_PROVIDER__: unknown };
          let next = 0;
          const turns = [
            { calls: [{ name: 'createAlbum', input: { name: 'Road songs', songIds: ['s1', 's2'] } }, { name: 'deleteSong', input: { songId: 's3' } }], text: '' },
            { calls: [], text: 'I will make an album called Road songs with two songs. I also found an old song to delete.' },
          ];
          g.__VV_E2E_PROVIDER__ = {
            async send() {
              return { ok: false, code: 'failed' };
            },
            async sendTools() {
              const turn = turns[Math.min(next++, turns.length - 1)]!;
              return { ok: true, text: turn.text, toolCalls: turn.calls.map((c, i) => ({ id: `call_${next}_${i}`, ...c })), stop: turn.calls.length ? 'tool_use' : 'end' };
            },
          };
        });
        await page.reload();
        await expect(page.getByTestId('song-row')).toHaveCount(3);
        await page.getByTestId('menu').click();
        await page.getByTestId('settings-button').click();
        await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
        await page.getByTestId('helper-key').fill('sk-ant-fake-key-0000001234');
        await page.getByTestId('helper-key-save').click();
        await expect(page.getByTestId('helper-key-tail')).toContainText('1234');
        await page.getByTestId('settings-back').click();
      });

      test('Ask sheet, prompt', async ({ page }) => {
        await page.getByTestId('ask-cover').click();
        await expect(page.getByTestId('ask-sheet')).toBeVisible();
        await expect(page.getByTestId('ask-input')).toHaveValue('Make an album called ');
        await shot(page, `sheet-ask-prompt-${name}`);
      });

      test('Ask sheet, review', async ({ page }) => {
        await page.getByTestId('ask-open').click();
        await page.getByTestId('ask-input').fill('Make an album called Road songs');
        await page.getByTestId('ask-send').click();
        await expect(page.getByTestId('ask-row')).toHaveCount(2);
        await shot(page, `sheet-ask-review-${name}`);
      });
    });

    test.describe('with albums', () => {
      test.beforeEach(async ({ page }) => {
        // A second open() would add a second seed; reload with the albums in the same store instead.
        await page.evaluate((extra) => {
          const store = JSON.parse(localStorage.getItem('verses-and-vinyl:files') ?? '{}');
          localStorage.setItem('verses-and-vinyl:files', JSON.stringify({ ...store, ...extra }));
        }, albumFiles);
        await page.reload();
        await expect(page.getByTestId('album-cover')).toHaveCount(2);
      });

      test('library with albums', async ({ page }) => {
        await shot(page, `library-albums-${name}`);
      });

      test('albums screen', async ({ page }) => {
        await page.getByTestId('albums-see-all').click();
        await expect(page.getByTestId('albums-cell')).toHaveCount(2);
        await shot(page, `albums-${name}`);
      });

      test('album screen', async ({ page }) => {
        await page.getByLabel('Open album Road songs').click();
        await expect(page.getByTestId('track-row')).toHaveCount(2);
        await shot(page, `album-${name}`);
      });

      test('Add to album sheet', async ({ page }) => {
        // Singles leaves out songs on an album; the editor test song is on one.
        await page.getByTestId('view-all').click();
        await openEditor(page);
        await page.getByTestId('add-to-album').click();
        await expect(page.getByTestId('album-option')).toHaveCount(2);
        await shot(page, `sheet-add-to-album-${name}`);
      });
    });
  });
}
