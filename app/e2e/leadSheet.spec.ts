import { leadSheetHtml } from '@verses-and-vinyl/domain';
import type { Song } from '@verses-and-vinyl/domain';
import { harbourLights } from '../../domain/src/__tests__/fixtures';
import { expect, test } from './fixtures';

// Epic #18, R2: two taps from the editor. `window.print()` blocks headless Chromium, so the print window is a fake.
test('R2: the lead sheet is two taps from the editor', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { sheet?: string; printed?: boolean };
    window.open = () => ({ document: { write: (html: string) => (w.sheet = html), close: () => {} }, print: () => (w.printed = true) }) as unknown as Window;
  });
  await page.goto('/');
  await page.getByTestId('new-song').click();
  await page.getByTestId('song-title').fill('Morning Light');
  await page.getByTestId('lyric-line').first().fill('First line\nSecond line');
  await page.getByTestId('export').click();
  await page.getByTestId('export-lead-sheet').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: boolean }).printed)).toBe(true);
  const html = await page.evaluate(() => (window as unknown as { sheet: string }).sheet);
  expect(html).toContain('LEAD SHEET');
  expect(html).toContain('>Second line<');
});

test('the lead sheet of an empty song is off', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('new-song').click();
  await page.getByTestId('export').click();
  await expect(page.getByTestId('export-lead-sheet')).toBeDisabled();
});

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1180, height: 820 }]) {
  test(`both print buttons fit at ${size.width} x ${size.height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await page.goto('/');
    await page.getByTestId('new-song').click();
    await page.getByTestId('lyric-line').first().fill('First line');
    await page.getByTestId('export').click();
    await expect(page.getByTestId('export-sheet')).toBeVisible();
    const boxes = [];
    for (const id of ['export-close', 'export-copy', 'export-share', 'export-print', 'export-lead-sheet']) {
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
      boxes.push((await page.getByTestId(id).boundingBox())!);
    }
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    }
    // A picture for the pull request. Nothing compares it.
    await page.waitForTimeout(500);
    await page.screenshot({ path: `e2e/screenshots/lead-sheet-buttons-${size.width}.png`, animations: 'disabled' });
  });
}

// R8: measured as drawn, not as planned. Each chord is over its letter, no text is cut off, and no two texts touch.
test('R8: chords start over their letters, and nothing is cut off', async ({ page }) => {
  const song: Song = harbourLights();
  // Side-by-side chords, a chord inside a word, a chord after the end, an accent, and a line that wraps.
  song.sections.in!.lines.push({
    id: 'hard',
    text: 'Señorita, the lanterns are swinging above the boats tonight and nobody sleeps',
    chords: [['Ebmaj7', 0], ['F#m7b5', 2], ['G', 16], ['Cadd9', 52], ['D', 77]].map(([symbol, offset], i) => ({ id: `h${i}`, symbol: symbol as string, offset: offset as number })),
  });
  await page.setContent(leadSheetHtml(song));
  const got = await page.evaluate(() => {
    const svg = document.querySelector('svg')!;
    const view = svg.viewBox.baseVal;
    const all = [...document.querySelectorAll('text')].map((el) => {
      const box = el.getBBox();
      return { cls: el.getAttribute('class'), text: el.textContent, x: el.getStartPositionOfChar(0).x, right: el.getEndPositionOfChar(el.getNumberOfChars() - 1).x, bottom: box.y + box.height, base: +el.getAttribute('y')! };
    });
    return { all, width: view.width, height: view.height };
  });
  for (const t of got.all) {
    expect(t.x, t.text!).toBeGreaterThanOrEqual(-0.5);
    expect(t.right, t.text!).toBeLessThanOrEqual(got.width + 0.5);
    expect(t.bottom, t.text!).toBeLessThanOrEqual(got.height);
  }
  const lyrics = got.all.filter((t) => t.cls === 'lyric');
  const chords = got.all.filter((t) => t.cls === 'chord');
  const expected = song.arrangement.flatMap((o) => song.sections[o.sectionId]!.lines).flatMap((l) => l.chords.map((c) => ({ symbol: c.symbol, letter: l.text[c.offset] })));
  expect(chords.map((c) => c.text)).toEqual(expected.map((c) => c.symbol));
  chords.forEach((chord, i) => {
    const letter = expected[i]!.letter;
    if (!letter) return;
    const under = lyrics.find((l) => l.base > chord.base && l.base - chord.base < 14 && Math.abs(l.x - chord.x) <= 1);
    expect(under?.text?.[0], `${chord.text} ${i}`).toBe(letter);
  });
  for (const row of [lyrics, chords]) {
    for (const a of row) {
      for (const b of row) if (a !== b && a.base === b.base && a.x < b.x) expect(a.right, `${a.text} | ${b.text}`).toBeLessThanOrEqual(b.x + 0.5);
    }
  }
});

for (const format of ['Letter', 'A4']) {
  test(`R9: a full song prints on one ${format} page`, async ({ page }) => {
    await page.setContent(leadSheetHtml(harbourLights()));
    const pdf = await page.pdf({ format });
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  });
}
