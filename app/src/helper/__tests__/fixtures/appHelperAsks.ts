/**
 * R6 of epic #137: the 12 asks of the app helper, over one fixture library.
 * `expected` is what a good model should propose. `script` is a plausible tool-call sequence that matches it:
 * the unit test replays it through the loop (this tests the plumbing, not the model). The live script
 * (appHelper.live.test.ts) sends the same asks to the real API and writes a report for a reviewer to grade.
 */
import { createSong, type Album, type AppState, type Song } from '@verses-and-vinyl/domain';
import { toolEnd, toolUse, type ToolTurnRequest, type ToolTurnResult } from '../../chatProvider';

export const NOW = 1_800_000_000_000;

function song(id: string, title: string, extra: Partial<Song> = {}): Song {
  let n = 0;
  const base = createSong(NOW, () => `${id}-${++n}`);
  return { ...base, id, title, updatedAt: NOW - 1000, ...extra };
}

const album = (id: string, name: string, trackIds: string[]): Album => ({ id, name, color: 'pink', trackIds, updatedAt: NOW - 1000, schemaVersion: 1 });

export const BLUE = 'song-blue';
export const NIGHT = 'song-night';
export const OLD = 'song-old';
export const SUN1 = 'song-sunrise';
export const SUN2 = 'song-sun';
export const ROAD = 'album-road';
export const SUMMER = 'album-summer';

export function fixtureLibrary(): AppState {
  return {
    songs: [
      song(BLUE, 'Blue hours', { key: 'G major', bpm: 80 }),
      song(NIGHT, 'Night drive', { key: 'A minor', bpm: 110 }),
      song(OLD, 'Old idea'),
      song(SUN1, 'Sunrise on the highway'),
      song(SUN2, 'Under the sun'),
    ],
    albums: [album(ROAD, 'Road songs', [OLD, NIGHT]), album(SUMMER, 'Summer', [])],
  };
}

export interface ExpectedRow {
  name: string;
  /** The input fields that must match. Others may be there. */
  input: Record<string, unknown>;
  keep?: boolean;
}

/** One assistant turn: the calls it makes, or a function that reads the earlier answers (for ids that the draft made). */
type Step = { name: string; input: unknown }[] | ((req: ToolTurnRequest) => { name: string; input: unknown }[]);

export interface AppAsk {
  n: number;
  ask: string;
  expected: ExpectedRow[];
  steps: Step[];
  reply: string;
  /** Waits on another issue. */
  needs?: string;
}

/** Reads `New song id: x` and friends from the answers in the last tool turn. */
function lastAnswers(req: ToolTurnRequest): string {
  const last = req.turns[req.turns.length - 1];
  return last?.role === 'tool' ? last.results.map((r) => r.content).join('\n') : '';
}
const idAfter = (text: string, label: string) => text.match(new RegExp(`${label}: ([^\\s()]+)`))?.[1] ?? 'missing';

export const ASKS: AppAsk[] = [
  {
    n: 1, ask: 'Make an album called Road songs',
    expected: [{ name: 'createAlbum', input: { name: 'Road songs' } }],
    steps: [[{ name: 'createAlbum', input: { name: 'Road songs' } }]],
    reply: 'I will make an album called Road songs.',
  },
  {
    n: 2, ask: 'Put Blue hours and Night drive on Road songs',
    expected: [{ name: 'addToAlbum', input: { albumId: ROAD, songIds: [BLUE, NIGHT] } }],
    steps: [[{ name: 'addToAlbum', input: { albumId: ROAD, songIds: [BLUE, NIGHT] } }]],
    reply: 'I will put both songs on Road songs.',
  },
  {
    n: 3, ask: 'Make an album called Summer with all my songs that have sun in the title',
    expected: [{ name: 'createAlbum', input: { name: 'Summer', songIds: [SUN1, SUN2] } }],
    steps: [
      [{ name: 'searchSongs', input: { text: 'sun' } }],
      [{ name: 'createAlbum', input: { name: 'Summer', songIds: [SUN1, SUN2] } }],
    ],
    reply: 'I will make Summer with the two songs that have sun in the title.',
  },
  {
    n: 4, ask: 'Start a new song in D major, folk, slow',
    expected: [{ name: 'newSong', input: { key: 'D major' } }],
    steps: [[{ name: 'newSong', input: { key: 'D major', bpm: 65, sound: 'Slow acoustic folk' } }]],
    reply: 'I will start a slow folk song in D major.',
  },
  {
    n: 5, ask: 'Start a song on G C Em D', needs: '#149 (chords on a new song need setLineText and more than one chord per line)',
    expected: [{ name: 'newSong', input: {} }, { name: 'placeChord', input: { symbol: 'G', offset: 0 } }],
    steps: [
      [{ name: 'newSong', input: { key: 'G major' } }],
      (req) => {
        const a = lastAnswers(req);
        return [{ name: 'placeChord', input: { songId: idAfter(a, 'New song id'), sectionId: idAfter(a, 'New section id'), lineId: idAfter(a, 'New line id'), offset: 0, symbol: 'G' } }];
      },
    ],
    reply: 'I will start a song and put the first chord, G, on its first line.',
  },
  {
    n: 6, ask: 'Rename Old idea to Morning light',
    expected: [{ name: 'renameSong', input: { songId: OLD, title: 'Morning light' } }],
    steps: [[{ name: 'renameSong', input: { songId: OLD, title: 'Morning light' } }]],
    reply: 'I will rename Old idea to Morning light.',
  },
  {
    n: 7, ask: 'Set the tempo of Night drive to 92',
    expected: [{ name: 'setTempo', input: { songId: NIGHT, bpm: 92 } }],
    steps: [[{ name: 'setTempo', input: { songId: NIGHT, bpm: 92 } }]],
    reply: 'I will set Night drive to 92 beats a minute.',
  },
  {
    n: 8, ask: 'Change the key of Blue hours to E minor',
    expected: [{ name: 'setKey', input: { songId: BLUE, key: 'E minor' } }],
    steps: [[{ name: 'setKey', input: { songId: BLUE, key: 'E minor' } }]],
    reply: 'I will change Blue hours to E minor.',
  },
  {
    n: 9, ask: 'Take Old idea off Road songs',
    expected: [{ name: 'removeFromAlbum', input: { albumId: ROAD, songId: OLD } }],
    steps: [[{ name: 'removeFromAlbum', input: { albumId: ROAD, songId: OLD } }]],
    reply: 'I will take Old idea off Road songs. The song stays in your library.',
  },
  {
    n: 10, ask: 'Move Night drive to the top of Road songs',
    expected: [{ name: 'moveTrack', input: { albumId: ROAD, songId: NIGHT, to: 0 } }],
    steps: [
      [{ name: 'listAlbums', input: {} }],
      [{ name: 'moveTrack', input: { albumId: ROAD, songId: NIGHT, to: 0 } }],
    ],
    reply: 'I will move Night drive to track 1 on Road songs.',
  },
  {
    n: 11, ask: 'Make the sound of Blue hours dreamy synth pop with soft vocals',
    expected: [{ name: 'setSound', input: { songId: BLUE, sound: 'Dreamy synth pop with soft vocals' } }],
    steps: [[{ name: 'setSound', input: { songId: BLUE, sound: 'Dreamy synth pop with soft vocals' } }]],
    reply: 'I will set the sound of Blue hours.',
  },
  {
    n: 12, ask: 'Delete the album Summer',
    expected: [{ name: 'deleteAlbum', input: { albumId: SUMMER }, keep: false }],
    steps: [[{ name: 'deleteAlbum', input: { albumId: SUMMER } }]],
    reply: 'I will delete the album Summer. Its songs stay. It starts as Skip, so you can check it.',
  },
];

/** A fake tool provider script for one ask: each step becomes one assistant turn, then the reply. */
export function scriptFor(ask: AppAsk): ((req: ToolTurnRequest) => ToolTurnResult)[] {
  const steps = ask.steps.map((step) => (req: ToolTurnRequest) => {
    const calls = typeof step === 'function' ? step(req) : step;
    return toolUse(calls.map((c, i) => ({ ...c, id: `call_${i + 1}` })));
  });
  return [...steps, () => toolEnd(ask.reply)];
}
