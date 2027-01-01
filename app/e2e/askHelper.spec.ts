import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

// The Ask sheet (epic #137, #148, rubric R5). A test model stands in for Anthropic: the page asks
// `__VV_E2E_PROVIDER__`, so nothing leaves the page. The host guard in `fixtures.ts` checks that no request went
// to any host outside the allowed list, which api.anthropic.com is not.

const NOW = Date.parse('2026-06-01T12:00:00Z');

function songFile(id: string, title: string) {
  return {
    id,
    title,
    sections: { v: { id: 'v', kind: 'verse', name: 'Verse 1', lines: [{ id: `${id}l`, text: `${title} line`, chords: [] }] } },
    arrangement: [{ id: 'o1', sectionId: 'v' }],
    key: '',
    bpm: 0,
    updatedAt: NOW,
    schemaVersion: 1,
  };
}

const SONGS = [songFile('s1', 'Paper Planets'), songFile('s2', 'Harbour Song')];
const files = Object.fromEntries([
  ...SONGS.map((s) => [`/vv/songs/${s.id}.json`, JSON.stringify(s)]),
  ['/vv/index.json', JSON.stringify(SONGS.map((s) => ({ id: s.id, title: s.title, updatedAt: s.updatedAt, createdAt: s.updatedAt })))],
]);

type Turn = { text?: string; calls?: { name: string; input: unknown }[] };

/** Opens the app with two songs. `script` is the model's replies in order: calls, or the closing words. */
async function openApp(page: Page, script: Turn[]) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    ({ seed, turns }) => {
      if (!localStorage.getItem('verses-and-vinyl:files')) localStorage.setItem('verses-and-vinyl:files', JSON.stringify(seed));
      const g = globalThis as unknown as { __VV_E2E_TURNS__: number; __VV_E2E_ASKS__: string[]; __VV_E2E_PROVIDER__: unknown };
      g.__VV_E2E_TURNS__ = 0;
      g.__VV_E2E_ASKS__ = [];
      let next = 0;
      g.__VV_E2E_PROVIDER__ = {
        async send() {
          return { ok: false, code: 'failed' };
        },
        async sendTools(req: { turns: { role: string; text?: string }[] }) {
          g.__VV_E2E_TURNS__++;
          if (req.turns.length === 1) g.__VV_E2E_ASKS__.push(req.turns[0]!.text ?? '');
          const turn = turns[Math.min(next++, turns.length - 1)]!;
          const calls = (turn.calls ?? []).map((c, i) => ({ id: `call_${next}_${i}`, name: c.name, input: c.input }));
          return { ok: true, text: turn.text ?? '', toolCalls: calls, stop: calls.length ? 'tool_use' : 'end' };
        },
      };
    },
    { seed: files, turns: script },
  );
  await page.goto('/');
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('song-row')).toHaveCount(2);
}

async function turnHelperOn(page: Page) {
  await page.getByTestId('menu').click();
  await page.getByTestId('settings-button').click();
  await page.getByTestId('helper-switch').getByRole('switch').click({ force: true });
  await page.getByTestId('helper-key').fill('sk-ant-fake-key-0000001234');
  await page.getByTestId('helper-key-save').click();
  await expect(page.getByTestId('helper-key-tail')).toContainText('1234');
  await page.getByTestId('settings-back').click();
}

const modelTurns = (page: Page) => page.evaluate(() => (globalThis as unknown as { __VV_E2E_TURNS__: number }).__VV_E2E_TURNS__);
const cursorOf = (page: Page) =>
  page.getByTestId('ask-input').evaluate((el) => {
    const box = el as HTMLTextAreaElement;
    return { start: box.selectionStart, end: box.selectionEnd, length: box.value.length, value: box.value };
  });

const roadAlbum: Turn[] = [
  { calls: [{ name: 'createAlbum', input: { name: 'Road songs', songIds: ['s1', 's2'] } }] },
  { text: 'I will make the album Road songs with both songs.' },
];

test('the helper is off: no sparkle, no Ask cover, no sheet (R5)', async ({ page }) => {
  await openApp(page, roadAlbum);
  await expect(page.getByTestId('ask-open')).toHaveCount(0);
  await expect(page.getByTestId('ask-cover')).toHaveCount(0);
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  await page.getByTestId('song-row').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('ask-open-editor')).toHaveCount(0);
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  expect(await modelTurns(page)).toBe(0);
});

test('the Ask cover pre-fills the box, and an ask makes an album that Undo takes away (R5)', async ({ page }) => {
  await openApp(page, roadAlbum);
  await turnHelperOn(page);
  await expect(page.getByTestId('ask-open')).toBeVisible();
  await expect(page.getByTestId('ask-cover')).toBeVisible();
  await expect(page.getByTestId('album-cover')).toHaveCount(0);
  // Nothing is sent until the songwriter asks.
  expect(await modelTurns(page)).toBe(0);

  await page.getByTestId('ask-cover').click();
  await expect(page.getByTestId('ask-sheet')).toBeVisible();
  await expect(page.getByTestId('ask-input')).toHaveValue('Make an album called ');
  const pre = await cursorOf(page);
  expect(pre).toMatchObject({ start: pre.length, end: pre.length });
  await page.getByTestId('ask-input').pressSequentially('Road songs');
  await expect(page.getByTestId('ask-input')).toHaveValue('Make an album called Road songs');
  await page.getByTestId('ask-send').click();

  await expect(page.getByTestId('ask-text')).toHaveText('I will make the album Road songs with both songs.');
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await expect(page.getByTestId('ask-row')).toContainText('Road songs');
  await expect(page.getByTestId('ask-keep')).toHaveAttribute('aria-checked', 'true');
  // One ask with one round of tools is two model turns, and the first message holds the ask.
  expect(await modelTurns(page)).toBe(2);
  await expect(page.getByTestId('album-cover')).toHaveCount(0);

  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  await expect(page.getByTestId('album-cover')).toHaveCount(1);
  await expect(page.getByTestId('album-cover')).toContainText('Road songs');
  await expect(page.getByTestId('albums-row')).toContainText('2 tracks');
  await expect(page.getByTestId('toast')).toContainText('Applied 1 change');

  await page.getByTestId('toast-undo').click();
  await expect(page.getByTestId('album-cover')).toHaveCount(0);
  await expect(page.getByTestId('ask-cover')).toBeVisible();
  // Redo brings it back, from the same button as a delete's.
  await page.getByTestId('redo-delete').click();
  await expect(page.getByTestId('album-cover')).toHaveCount(1);
  await page.getByTestId('undo-delete').click();
  await expect(page.getByTestId('album-cover')).toHaveCount(0);
  expect(await modelTurns(page)).toBe(2);

  // No request to another host is checked here: the host guard in `fixtures.ts` fails any test that makes one.
});

test('inside a song only the song helper shows; the app-wide Ask is on My Songs (owner, 2026-12-13)', async ({ page }) => {
  await openApp(page, roadAlbum);
  await turnHelperOn(page);
  await expect(page.getByTestId('ask-open')).toHaveCount(1);
  await page.getByTestId('song-row').first().click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('helper-button')).toHaveCount(1);
  await expect(page.getByTestId('ask-open-editor')).toHaveCount(0);
});

test('the album survives a reload after Apply', async ({ page }) => {
  await openApp(page, roadAlbum);
  await turnHelperOn(page);
  await page.getByTestId('ask-cover').click();
  await page.getByTestId('ask-input').fill('Make an album called Road songs');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('album-cover')).toContainText('Road songs');

  await page.reload();
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('album-cover')).toHaveCount(1);
  await expect(page.getByTestId('album-cover')).toContainText('Road songs');
  await expect(page.getByTestId('albums-row')).toContainText('2 tracks');
});

test('a rename shows in the open editor, and words typed before it survive a reload with the new title', async ({ page }) => {
  await openApp(page, [
    { calls: [{ name: 'renameSong', input: { songId: 's1', title: 'Paper Moons' } }] },
    { text: 'I will rename it.' },
  ]);
  await turnHelperOn(page);
  await page.getByTestId('song-row').filter({ hasText: 'Paper Planets' }).click();
  await expect(page.getByTestId('editor')).toBeVisible();
  // Typed just now: still waiting for the autosave when the ask starts.
  await page.getByTestId('lyric-line').first().fill('Typed before the ask');
  // The app-wide Ask lives outside a song (owner, 2026-12-13): go back to My Songs to ask.
  await page.getByTestId('back').click();
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Rename this song to Paper Moons');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  await page.getByTestId('song-row').filter({ hasText: 'Paper Moons' }).click();
  await expect(page.getByTestId('song-title')).toHaveValue('Paper Moons');
  await expect(page.getByTestId('lyric-line').first()).toHaveValue('Typed before the ask');

  await page.reload();
  await expect(page.getByTestId('library')).toBeVisible();
  await page.getByTestId('song-row').filter({ hasText: 'Paper Moons' }).click();
  await expect(page.getByTestId('song-title')).toHaveValue('Paper Moons');
  await expect(page.getByTestId('lyric-line').first()).toHaveValue('Typed before the ask');
});

test('a delete made by Apply stays gone after a reload', async ({ page }) => {
  await openApp(page, [
    { calls: [{ name: 'deleteSong', input: { songId: 's2' } }] },
    { text: 'I will delete it.' },
  ]);
  await turnHelperOn(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Delete Harbour Song');
  await page.getByTestId('ask-send').click();
  await page.getByTestId('ask-keep').click();
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('song-row')).toHaveCount(1);

  await page.reload();
  await expect(page.getByTestId('library')).toBeVisible();
  await expect(page.getByTestId('song-row')).toHaveCount(1);
  await expect(page.getByTestId('song-row')).toContainText('Paper Planets');
});

test('two quick taps on Apply make one album and one undo step', async ({ page }) => {
  await openApp(page, roadAlbum);
  await turnHelperOn(page);
  await page.getByTestId('ask-cover').click();
  await page.getByTestId('ask-input').fill('Make an album called Road songs');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  // Two clicks in the same task, before the first Apply can finish.
  await page.getByTestId('ask-apply').evaluate((el) => {
    (el as HTMLElement).click();
    (el as HTMLElement).click();
  });
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  await expect(page.getByTestId('album-cover')).toHaveCount(1);
  await page.getByTestId('toast-undo').click();
  await expect(page.getByTestId('album-cover')).toHaveCount(0);
  // One step only: a second Undo has nothing left to undo.
  await expect(page.getByTestId('undo-delete')).toBeDisabled();
});

test('a chip fills the box and the cursor goes to the right place', async ({ page }) => {
  await openApp(page, roadAlbum);
  await turnHelperOn(page);
  await page.getByTestId('ask-open').click();
  await expect(page.getByTestId('ask-chip')).toHaveCount(5);
  await expect(page.getByTestId('ask-send')).toBeDisabled();
  await expect(page.getByTestId('ask-input')).toHaveValue('');

  await page.getByTestId('ask-chip').nth(2).click();
  await expect(page.getByTestId('ask-input')).toHaveValue('New song in D, folk, slow');
  const end = await cursorOf(page);
  expect(end).toMatchObject({ start: end.length, end: end.length });
  await expect(page.getByTestId('ask-send')).toBeEnabled();

  await page.getByTestId('ask-chip').nth(1).click();
  await expect(page.getByTestId('ask-input')).toHaveValue('Put my  songs on an album');
  await expect.poll(() => cursorOf(page).then((c) => c.start)).toBe('Put my '.length);
  await page.getByTestId('ask-input').pressSequentially('3');
  await expect(page.getByTestId('ask-input')).toHaveValue('Put my 3 songs on an album');
  expect(await modelTurns(page)).toBe(0);
});

test('a delete row starts as Skip, and Apply waits for a kept row', async ({ page }) => {
  await openApp(page, [
    { calls: [{ name: 'deleteSong', input: { songId: 's2' } }] },
    { text: 'I found one song to delete.' },
  ]);
  await turnHelperOn(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Delete Harbour Song');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await expect(page.getByTestId('ask-keep')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('ask-mark')).toContainText('Starts as Skip');
  await expect(page.getByTestId('ask-apply')).toBeDisabled();
  await page.getByTestId('ask-keep').click();
  await expect(page.getByTestId('ask-keep')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('ask-apply')).toBeEnabled();
  // Discard leaves the library as it was.
  await page.getByTestId('ask-discard').click();
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  await expect(page.getByTestId('song-row')).toHaveCount(2);
});

test('a question shows only the answer and Done', async ({ page }) => {
  await openApp(page, [{ text: 'Two songs have no key yet.' }]);
  await turnHelperOn(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-chip').nth(4).click();
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-text')).toHaveText('Two songs have no key yet.');
  await expect(page.getByTestId('ask-row')).toHaveCount(0);
  await expect(page.getByTestId('ask-apply')).toHaveCount(0);
  await page.getByTestId('ask-done').click();
  await expect(page.getByTestId('ask-sheet')).toHaveCount(0);
  expect(await modelTurns(page)).toBe(1);
});

test('a call that cannot be made shows one quiet line', async ({ page }) => {
  await openApp(page, [
    { calls: [{ name: 'renameSong', input: { songId: 'nope', title: 'X' } }, { name: 'renameSong', input: { songId: 's1', title: 'Paper Moons' } }] },
    { text: 'Done.' },
  ]);
  await turnHelperOn(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Rename things');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await expect(page.getByTestId('ask-dropped')).toHaveText('1 change could not be made');
});

test('Stop cancels the ask and brings the box back', async ({ page }) => {
  await openApp(page, roadAlbum);
  // A model that never answers, so Stop is the only way out.
  await page.evaluate(() => {
    const g = globalThis as unknown as { __VV_E2E_PROVIDER__: { sendTools: (req: { signal?: AbortSignal }) => Promise<unknown> } };
    g.__VV_E2E_PROVIDER__.sendTools = (req) => new Promise((resolve) => req.signal?.addEventListener('abort', () => resolve({ ok: false, code: 'failed' })));
  });
  await turnHelperOn(page);
  await page.getByTestId('ask-open').click();
  await page.getByTestId('ask-input').fill('Make an album');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-working')).toContainText('Thinking…');
  await page.getByTestId('ask-stop').click();
  await expect(page.getByTestId('ask-working')).toHaveCount(0);
  await expect(page.getByTestId('ask-send')).toBeVisible();
  await expect(page.getByTestId('ask-error')).toHaveCount(0);
});

// R7 of epic #137 (#149): a new song from a sound, a key and chords opens in the editor.
test('a new song on a key, a sound and chords opens with them in place (R7)', async ({ page }) => {
  const verse = { kind: 'verse', lines: ['G', 'C', 'Em', 'D'].map((symbol) => ({ chords: [{ symbol }] })) };
  const chorus = { kind: 'chorus', lines: ['C', 'G'].map((symbol) => ({ chords: [{ symbol }] })) };
  await openApp(page, [
    { calls: [{ name: 'newSong', input: { title: 'Road dust', key: 'D major', bpm: 76, sound: 'folk, slow, acoustic guitar', sections: [verse, chorus] } }] },
    { text: 'I will start Road dust in D major.' },
  ]);
  await turnHelperOn(page);
  await page.getByTestId('ask-cover').click();
  await page.getByTestId('ask-input').fill('Start a song on G C Em D in D major, folk, slow');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await page.getByTestId('ask-apply').click();

  await expect(page.getByTestId('editor')).toBeVisible();
  await expect(page.getByTestId('song-title')).toHaveValue('Road dust');
  await expect(page.getByTestId('key-tag')).toContainText('D major');
  await expect(page.getByTestId('bpm-tag')).toHaveText('76 bpm');
  // The song opens in Lyrics mode: the chords show over the empty lines, so the new song does not look empty.
  await expect(page.getByTestId('chord-pill')).toHaveText(['G', 'C', 'Em', 'D', 'C', 'G']);
  await page.getByTestId('mode-sound').click();
  await expect(page.getByTestId('sound-input')).toHaveValue('folk, slow, acoustic guitar');
  await page.getByTestId('mode-chords').click();
  await expect(page.getByTestId('chord-pill')).toHaveText(['G', 'C', 'Em', 'D', 'C', 'G']);
  // The chords are in the saved song: they are still there after the app opens again.
  await page.reload();
  await page.getByTestId('song-row').filter({ hasText: 'Road dust' }).click();
  await page.getByTestId('mode-chords').click();
  await expect(page.getByTestId('chord-pill')).toHaveText(['G', 'C', 'Em', 'D', 'C', 'G']);
});

// #217 (R11 of epic #211): "Ask for players" from the Band card and from the band editor.
const bandTurns: Turn[] = [
  {
    calls: [
      {
        name: 'createBand',
        input: {
          name: 'Night Bus',
          songId: 's1',
          players: [
            { instrument: 'fingerpicked nylon guitar', qualities: 'warm, close' },
            { instrument: 'upright bass', qualities: 'a little behind the beat' },
            { instrument: 'brushed drums', qualities: 'soft and steady' },
          ],
        },
      },
    ],
  },
  { text: 'Here is a band of three for Paper Planets.' },
];
const BAND_PROMPT = 'fingerpicked nylon guitar (warm, close), upright bass (a little behind the beat), brushed drums (soft and steady)';

async function openSound(page: Page) {
  await page.getByTestId('song-row').filter({ hasText: 'Paper Planets' }).click();
  await page.getByTestId('mode-sound').click();
}

test('Ask for players makes a band the song uses, and one Undo removes both (R11)', async ({ page }) => {
  await openApp(page, bandTurns);
  await turnHelperOn(page);
  await openSound(page);
  await page.getByTestId('band-ask').click();
  await expect(page.getByTestId('ask-input')).toHaveValue('Suggest a band for this song: ');
  const pre = await cursorOf(page);
  expect(pre).toMatchObject({ start: pre.length, end: pre.length });
  await page.getByTestId('ask-input').pressSequentially('slow and dusty');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await expect(page.getByTestId('ask-row')).toContainText('Night Bus');
  await expect(page.getByTestId('ask-row')).toContainText('upright bass (a little behind the beat)');
  const asked = await page.evaluate(() => (globalThis as unknown as { __VV_E2E_ASKS__: string[] }).__VV_E2E_ASKS__);
  expect(asked[0]).toContain('The open song: s1 | Paper Planets | key: not set');

  await page.getByTestId('ask-apply').click();
  // The editor stays on the Sound tab and shows the band.
  await expect(page.getByTestId('band-name')).toHaveText('Night Bus');
  await expect(page.getByTestId('player-row')).toHaveCount(3);
  await expect(page.getByTestId('sound-preview')).toContainText(BAND_PROMPT);

  await page.getByTestId('toast-undo').click();
  await expect(page.getByTestId('band-name')).toHaveCount(0);
  await expect(page.getByTestId('player-row')).toHaveCount(0);
  await expect(page.getByTestId('sound-preview')).not.toContainText('upright bass');
  await page.getByTestId('back').click();
  await expect(page.getByTestId('bands-row')).toContainText('No bands yet');

  // It stays so after the app opens again.
  await page.reload();
  await expect(page.getByTestId('bands-row')).toContainText('No bands yet');
  await openSound(page);
  await expect(page.getByTestId('band-name')).toHaveCount(0);
});

test('the Undo and Redo at the top of the editor take back an Ask band change (R11)', async ({ page }) => {
  // Matt, 2027-01-01: the toast's Undo worked, the one at the top of the screen did not.
  await openApp(page, bandTurns);
  await turnHelperOn(page);
  await openSound(page);
  await page.getByTestId('band-ask').click();
  await page.getByTestId('ask-input').pressSequentially('slow and dusty');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(1);
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('band-name')).toHaveText('Night Bus');

  await page.getByTestId('undo').click();
  await expect(page.getByTestId('band-name')).toHaveCount(0);
  await expect(page.getByTestId('player-row')).toHaveCount(0);
  await page.getByTestId('redo').click();
  await expect(page.getByTestId('band-name')).toHaveText('Night Bus');
  await expect(page.getByTestId('player-row')).toHaveCount(3);
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('band-name')).toHaveCount(0);
  await page.getByTestId('back').click();
  await expect(page.getByTestId('bands-row')).toContainText('No bands yet');
});

test('Ask for players in the band editor changes the band, and Undo puts it back (R11)', async ({ page }) => {
  await openApp(page, [
    { calls: [{ name: 'createBand', input: { name: 'Night Bus', players: [{ instrument: 'banjo' }] } }] },
    { text: 'Made.' },
  ]);
  await turnHelperOn(page);
  await openSound(page);
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').fill('cello');
  await page.getByTestId('band-save-as').click();
  await page.getByTestId('band-name-input').fill('The Porch');
  await page.getByTestId('band-save').click();
  await page.getByTestId('band-edit').click();
  await page.evaluate(() => {
    const g = globalThis as unknown as { __VV_E2E_PROVIDER__: { sendTools: (req: { turns: { role: string; text?: string }[] }) => Promise<unknown> } };
    g.__VV_E2E_PROVIDER__.sendTools = async (req) => {
      const id = /The open band: (\S+)/.exec(req.turns[0]!.text ?? '')![1];
      const calls = [
        { id: 'c1', name: 'setBandPlayers', input: { bandId: id, players: [{ instrument: 'pedal steel' }] } },
        { id: 'c2', name: 'renameBand', input: { bandId: id, name: 'Loft' } },
      ];
      return req.turns.length === 1 ? { ok: true, text: '', toolCalls: calls, stop: 'tool_use' } : { ok: true, text: 'Changed.', toolCalls: [], stop: 'end' };
    };
  });
  await page.getByTestId('bands-screen').getByTestId('band-ask').click();
  await expect(page.getByTestId('ask-input')).toHaveValue('Suggest players for the band The Porch: ');
  await page.getByTestId('ask-send').click();
  await expect(page.getByTestId('ask-row')).toHaveCount(2);
  await page.getByTestId('ask-apply').click();
  await expect(page.getByTestId('band-rename')).toHaveValue('Loft');
  await expect(page.getByTestId('bands-screen').getByTestId('instrument-input')).toHaveValue('pedal steel');
  await page.getByTestId('toast-undo').click();
  await expect(page.getByTestId('band-rename')).toHaveValue('The Porch');
  await expect(page.getByTestId('bands-screen').getByTestId('instrument-input')).toHaveValue('cello');
});

test('the helper is off: no Ask for players button, and no request (R11)', async ({ page }) => {
  await openApp(page, bandTurns);
  await openSound(page);
  await expect(page.getByTestId('band-card')).toBeVisible();
  await expect(page.getByTestId('band-ask')).toHaveCount(0);
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').fill('cello');
  await page.getByTestId('band-save-as').click();
  await page.getByTestId('band-name-input').fill('The Porch');
  await page.getByTestId('band-save').click();
  await page.getByTestId('band-edit').click();
  await expect(page.getByTestId('band-rename')).toBeVisible();
  await expect(page.getByTestId('band-ask')).toHaveCount(0);
  expect(await modelTurns(page)).toBe(0);
});

test('a new song that takes a band is kept on Back', async ({ page }) => {
  await openApp(page, roadAlbum);
  await openSound(page);
  await page.getByTestId('instrument-add').click();
  await page.getByTestId('instrument-input').fill('cello');
  await page.getByTestId('band-save-as').click();
  await page.getByTestId('band-name-input').fill('The Porch');
  await page.getByTestId('band-save').click();
  await page.getByTestId('back').click();
  await page.getByTestId('new-song').click();
  await page.getByTestId('mode-sound').click();
  await page.getByTestId('band-choose').click();
  await page.getByTestId('band-option').click();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('song-row')).toHaveCount(3);
});
