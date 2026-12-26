import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Hear the key, and tap notes on the Sound tab (#256). The web build plays nothing: it logs each sound.

const played = (page: Page) => page.evaluate(() => (globalThis as { __VV_E2E_NOTES__?: string[] }).__VV_E2E_NOTES__?.filter((x) => x !== 'stop') ?? []);
const clear = (page: Page) => page.evaluate(() => void ((globalThis as { __VV_E2E_NOTES__?: string[] }).__VV_E2E_NOTES__ = []));
const keySwitch = (page: Page) => page.getByRole('switch', { name: 'Play the scale when I pick a key' });

async function openSound(page: Page) {
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('song-title').fill('Porch light');
  await page.getByTestId('lyric-line').first().fill('Leave the porch light on for me');
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('notes-card')).toBeVisible();
}
async function pickKey(page: Page, key: string) {
  await page.getByTestId('sound-key').click();
  await page.getByTestId(`key-option-${key}`).click();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('details-sheet')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
});

test('R3: a picked key plays its scale once; Not set plays nothing', async ({ page }) => {
  await openSound(page);
  await page.getByTestId('sound-key').click();
  await page.getByTestId('key-option-G major').click();
  await expect.poll(() => played(page)).toEqual(['scale G major']);
  await page.getByTestId('key-option-E minor').click();
  await page.getByTestId('key-option-none').click();
  await expect(page.getByTestId('sound-key')).toContainText('Not set');
  expect(await played(page)).toEqual(['scale G major', 'scale E minor']);
});

test('R3: with the switch off a key is silent, also after a reload', async ({ page }) => {
  await openSound(page);
  await page.getByTestId('sound-key').click();
  await expect(keySwitch(page)).toBeChecked();
  await keySwitch(page).click();
  await page.getByTestId('key-option-G major').click();
  await page.getByTestId('details-done').click();
  await expect(page.getByTestId('sound-key')).toContainText('G major');
  expect(await played(page)).toEqual([]);

  await page.getByTestId('back').click();
  await page.reload();
  await page.getByTestId('song-row').click();
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('sound-key').click();
  await expect(keySwitch(page)).not.toBeChecked();
  await page.getByTestId('key-option-D major').click();
  await expect(page.getByTestId('sound-key')).toContainText('D major');
  expect(await played(page)).toEqual([]);
});

async function openPlay(page: Page) {
  await page.getByTestId('notes-play').click();
  await expect(page.getByTestId('play-screen')).toBeVisible();
  // The screen slides in; the keys must stand still before a finger lands. Its first frame is hidden, at the
  // place where it will end, so the place alone does not show that the slide is over.
  await page.getByTestId('play-screen').evaluate(async (screen) => {
    const frame = () => new Promise((next) => requestAnimationFrame(next));
    const moving = () => {
      for (let el: Element | null = screen; el; el = el.parentElement) {
        if (getComputedStyle(el).opacity !== '1' || el.getAnimations().some((a) => a.playState !== 'finished')) return true;
      }
      return screen.getBoundingClientRect().top !== 0;
    };
    while (moving()) await frame();
  });
}
const middle = async (page: Page, midi: number) => {
  const b = (await page.getByTestId(`play-key-${midi}`).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height * 0.85 };
};

test('R4: taps, a slide and the octave on the play screen', async ({ page }) => {
  await openSound(page);
  await expect(page.getByTestId('notes-hint')).toContainText('no key');
  await pickKey(page, 'G major');
  await openPlay(page);
  await expect(page.getByTestId('play-key')).toHaveText('G major');
  await expect(page.getByTestId('play-key-66')).toHaveText('F#');
  await expect(page.getByTestId('play-key-65')).toHaveText('F');
  await clear(page);

  // A note of the key, one outside it, and one an octave up.
  for (const midi of [59, 65, 71]) {
    const { x, y } = await middle(page, midi);
    await page.mouse.click(x, y);
  }
  expect(await played(page)).toEqual(['note 59', 'note 65', 'note 71']);
  await clear(page);

  const from = await middle(page, 55);
  const to = await middle(page, 66);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 40 });
  await page.mouse.up();
  expect(await played(page)).toEqual([55, 57, 59, 60, 62, 64, 66].map((n) => `note ${n}`));
  await clear(page);

  await page.getByTestId('play-octave').click();
  const low = await middle(page, 43);
  await page.mouse.click(low.x, low.y);
  expect(await played(page)).toEqual(['note 43']);
  await page.getByTestId('play-close').click();
  await expect(page.getByTestId('play-screen')).toHaveCount(0);
});

test('R4: the keys play the new octave at once, also when frames are slow', async ({ page }) => {
  // The gesture library passes on a new handler one frame late.
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (run) => ((globalThis as { __SLOW__?: boolean }).__SLOW__ ? window.setTimeout(() => real(run), 1000) : real(run));
  });
  await page.reload();
  await openSound(page);
  await openPlay(page);
  await page.evaluate(() => void ((globalThis as { __SLOW__?: boolean }).__SLOW__ = true));
  await page.getByTestId('play-octave').click();
  const { x, y } = await middle(page, 48);
  await page.mouse.click(x, y);
  expect(await played(page)).toEqual(['note 48']);
});

test('R4: two fingers play two notes at once', async ({ page }) => {
  await openSound(page);
  await openPlay(page);
  const a = { ...(await middle(page, 60)), id: 1 };
  const b = { ...(await middle(page, 64)), id: 2 };
  // Real touches, so more than one finger can be down.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: (typeof a)[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [a]);
  await touch('touchStart', [a, b]);
  await expect.poll(() => played(page)).toEqual(['note 60', 'note 64']);
  // The second finger slides while the first one stays, and the first note does not sound again.
  await touch('touchMove', [a, { ...(await middle(page, 67)), id: 2 }]);
  await expect.poll(() => played(page)).toEqual(['note 60', 'note 64', 'note 67']);
  await touch('touchEnd', []);
  // Both fingers have lifted, so the next touch plays again.
  await touch('touchStart', [a]);
  await touch('touchEnd', []);
  await expect.poll(() => played(page)).toEqual(['note 60', 'note 64', 'note 67', 'note 60']);
});

test('R8: record a tune, hear it back, and find it again after Done', async ({ page }) => {
  await openSound(page);
  await openPlay(page);
  await expect(page.getByTestId('play-tune')).toBeDisabled();
  await page.getByTestId('play-record').click();
  await expect(page.getByTestId('play-record')).toHaveText('Stop');
  const tune = [60, 64, 67, 72, 67];
  for (const midi of tune) {
    const { x, y } = await middle(page, midi);
    await page.mouse.click(x, y, { delay: 60 });
  }
  await expect(page.getByTestId('play-status')).toHaveText('Recording: 5 notes');
  await page.getByTestId('play-record').click();
  await expect(page.getByTestId('play-status')).toContainText('Your tune: 5 notes');
  await clear(page);
  await page.getByTestId('play-tune').click();
  await expect.poll(() => played(page)).toEqual(tune.map((n) => `note ${n}`));
  await expect(page.getByTestId('play-tune')).toHaveText('Play');

  await page.getByTestId('play-close').click();
  await expect(page.getByTestId('play-screen')).toHaveCount(0);
  await openPlay(page);
  await expect(page.getByTestId('play-status')).toContainText('Your tune: 5 notes');
});

test('R5: sounds never change the song', async ({ page }) => {
  await openSound(page);
  await pickKey(page, 'A minor');
  await page.getByLabel('Undo').click();
  await expect(page.getByTestId('sound-key')).toContainText('Not set');
  // Notes must not add a step, which would clear Redo.
  await expect(page.getByLabel('Redo')).toBeEnabled();
  await page.getByTestId('notes-scale').click();
  await openPlay(page);
  await page.getByTestId('play-record').click();
  const { x, y } = await middle(page, 65);
  await page.mouse.click(x, y);
  await page.getByTestId('play-close').click();
  await expect(page.getByTestId('play-screen')).toHaveCount(0);
  expect(await played(page)).toEqual(['scale A minor', 'scale C major', 'note 65']);
  await page.getByLabel('Redo').click();
  await expect(page.getByTestId('sound-key')).toContainText('A minor');
});

for (const [width, height] of [[320, 568], [390, 844], [1180, 820], [844, 390]] as const) {
  test(`R6: the play screen and the key sheet fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSound(page);
    await pickKey(page, 'C# major');
    await page.getByTestId('notes-card').scrollIntoViewIfNeeded();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/notes-card-${width}.png` });
    await openPlay(page);
    await expect(page.getByTestId('play-words')).toContainText('Leave the porch light on for me');
    expect((await page.getByTestId('play-words').boundingBox())!.height).toBeGreaterThanOrEqual(60);
    for (const id of ['play-record', 'play-tune', 'play-octave', 'play-close', 'play-status']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    const cut = await page.getByTestId('play-pad').evaluate((pad) => {
      const box = pad.getBoundingClientRect();
      if (box.left < 0 || box.right > innerWidth || box.bottom > innerHeight) return ['the pad'];
      return [...pad.querySelectorAll('[dir]')].filter((t) => t.scrollWidth > t.parentElement!.clientWidth || t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent);
    });
    expect(cut, 'names that are cut').toEqual([]);
    const a = await middle(page, 61);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/play-${width}.png` });
    await page.mouse.up();
    await page.getByTestId('play-close').click();
    await expect(page.getByTestId('play-screen')).toHaveCount(0);
    await page.getByTestId('sound-key').click();
    await expect(page.getByTestId('key-sound')).toBeInViewport({ ratio: 1 });
    if (process.env.SHOTS) {
      await page.waitForTimeout(700); // the sheet's spring, for the picture only
      await page.screenshot({ path: `${process.env.SHOTS}/key-sheet-${width}.png` });
    }
  });
}
