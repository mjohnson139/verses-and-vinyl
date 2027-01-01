/** The song actions: songs, sections, lines and chords. Each one wraps the domain function of the same job. */
import { MAX_CHORD_SYMBOL, cleanSymbol, changeChordSymbol, nudgeChord, placeChord, removeChord, tapStops } from '../anchors';
import { moveOccurrence, deleteOccurrence, makeUnique } from '../arrange';
import { removeFromAlbum } from '../albums';
import { CAPO_MAX, CREDIT_MAX, PLAY_NOTE_MAX, beatsPerBar, cleanMeter, parseBars, setSectionChart, setSongInfo, setStartTime } from '../chart';
import { KEYS, setBpm, setKey } from '../details';
import { SONG_TEXT_MAX, readSongText } from '../songText';
import { PLAYERS_MAX, setBand, setPlayers } from '../bands';
import { SOUND_MAX, setInstrumental, setSound } from '../sound';
import {
  SECTION_NAME_MAX, addLine, addSection, createSong, emptyLine, editLineText, joinWithPrevious, occurrenceCount, renameSection, repeatChorus, splitLineAt, updateLine, updateLines,
} from '../song';
import type { ID, IdFactory, LyricLine, SectionKind, Song } from '../types';
import {
  LINE_TEXT_MAX, SONG_TITLE_MAX, defineAction, findLine, findOccurrence, findSection, findSong, idField, mapSong, objectSchema,
  playersSchema,
} from './define';

const KINDS: SectionKind[] = ['verse', 'chorus', 'bridge', 'intro', 'outro', 'custom'];
const songId = idField('The id of the song.');
const sectionId = idField('The id of the section.');
const lineId = idField('The id of the line.');
const chordId = idField('The id of the chord.');
const occurrenceId = idField('The id of one place in the play order.');
const symbol = { type: 'string' as const, minLength: 1, maxLength: MAX_CHORD_SYMBOL, description: `The chord name, such as "G" or "Em7". At most ${MAX_CHORD_SYMBOL} characters, no square brackets.` };

/** The song of a `songId` input, as a reason or null. */
const songReason = (state: Parameters<typeof findSong>[0], id: string) => {
  const s = findSong(state, id);
  return typeof s === 'string' ? s : null;
};

interface SongOnly { songId: string }

/** The symbol as stored, or a reason. A symbol that cleaning would shorten (brackets, too long) is refused, not cut. */
function cleanChord(raw: string): string | { reason: string } {
  const clean = cleanSymbol(raw);
  if (!clean) return { reason: 'symbol: must have at least one character.' };
  return raw.trim() === clean ? clean : { reason: `symbol: must be at most ${MAX_CHORD_SYMBOL} characters, with no square brackets.` };
}

/** Changes one line. A function that returns the same line leaves the song as it is. */
function editLine(song: Song, sectionId: ID, id: ID, fn: (line: LyricLine) => LyricLine): Song {
  const line = song.sections[sectionId]?.lines.find((l) => l.id === id);
  if (!line) return song;
  const next = fn(line);
  return next === line ? song : updateLine(song, sectionId, id, () => next);
}

interface NewChord { symbol: string; at?: number }
interface NewLine { text?: string; chords?: NewChord[] }
interface NewSection { kind: SectionKind; name?: string; lines?: NewLine[] }
interface NewSongInput { title?: string; key?: string; bpm?: number | null; sound?: string; sections?: NewSection[] }

const newChord = objectSchema(
  { symbol, at: { type: 'integer', minimum: 0, description: 'UTF-16 units from the start of the line. Leave out to let the app choose.' } },
  ['symbol'],
);
const newLine = objectSchema({ text: { type: 'string', maxLength: LINE_TEXT_MAX }, chords: { type: 'array', maxItems: 12, items: newChord } }, []);
const newSection = objectSchema(
  { kind: { type: 'string', enum: KINDS }, name: { type: 'string', maxLength: SECTION_NAME_MAX }, lines: { type: 'array', maxItems: 16, items: newLine } },
  ['kind'],
);

/**
 * The chords of one new line as [offset, symbol] pairs, or a reason. A chord with `at` goes there ("at" must be a tap stop).
 * The others spread over the tap stops that are still free, left to right. A line with no words has one stop (offset 0),
 * which holds one chord, so the caller gives each chord of an empty line a line of its own (`planLines`).
 */
function placeNewChords(text: string, chords: NewChord[]): [number, string][] | string {
  const stops = tapStops(text);
  const taken = new Set<number>();
  for (const c of chords) {
    if (c.at === undefined) continue;
    if (!stops.includes(c.at)) return `at: ${c.at} must be the start of a letter, from 0 to ${text.length} (an emoji counts as 2).`;
    if (taken.has(c.at)) return `at: two chords on ${c.at}; a letter holds one chord.`;
    taken.add(c.at);
  }
  const free = stops.filter((o) => !taken.has(o));
  const loose = chords.filter((c) => c.at === undefined);
  if (loose.length > free.length) return 'There are more chords than places on that line.';
  const spot = (i: number) => free[Math.floor((i * free.length) / loose.length)]!;
  let next = 0;
  return chords.map((c): [number, string] => [c.at ?? spot(next++), c.symbol]);
}

/** The lines of a new section: [text, chords] each. An empty line with several chords and no `at` becomes one line per chord. */
function planLines(lines: NewLine[]): { text: string; chords: [number, string][] }[] | string {
  const out: { text: string; chords: [number, string][] }[] = [];
  for (const l of lines) {
    const text = l.text ?? '';
    const chords = l.chords ?? [];
    if (text.includes('\n')) return 'text: must be one line, with no line break.';
    if (!text && chords.length > 1 && chords.every((c) => c.at === undefined)) {
      for (const c of chords) out.push({ text, chords: [[0, c.symbol]] });
      continue;
    }
    const placed = placeNewChords(text, chords);
    if (typeof placed === 'string') return placed;
    out.push({ text, chords: placed });
  }
  return out;
}

/** The song of a newSong with sections: built from the sections in order, with no spare empty "Verse 1". */
function buildSections(song: Song, sections: NewSection[], makeId: IdFactory): Song {
  let out: Song = { ...song, sections: {}, arrangement: [] };
  for (const sec of sections) {
    const added = addSection(out, sec.kind, makeId, sec.name);
    const lines = planLines(sec.lines ?? []);
    if (typeof lines === 'string' || !lines.length) {
      out = added.song;
      continue;
    }
    const sectionId = added.song.arrangement[added.song.arrangement.length - 1]!.sectionId;
    out = updateLines(added.song, sectionId, () =>
      lines.map((l) => l.chords.reduce((line, [offset, sym]) => placeChord(line, offset, sym, makeId).line, { ...emptyLine(makeId), text: l.text })),
    );
  }
  return out;
}

export const newSong = defineAction<NewSongInput>({
  name: 'newSong',
  description: 'Make a new song: title, key ("G major"), tempo (30 to 300), sound, and sections with lines and chords. Write words in a line only if the songwriter asked for them.',
  input: objectSchema(
    {
      title: { type: 'string', maxLength: SONG_TITLE_MAX },
      key: { type: 'string', enum: ['', ...KEYS] },
      bpm: { type: ['integer', 'null'], minimum: 30, maximum: 300 },
      sound: { type: 'string', maxLength: SOUND_MAX },
      sections: {
        type: 'array',
        maxItems: 20,
        items: newSection,
        description: 'Played in order. A chord with no "at" is spread over the line. Several chords with no "at" on an empty line each get a line of their own.',
      },
    },
    [],
  ),
  examples: [
    {},
    { title: 'Paper Planets', key: 'G major', bpm: 92 },
    { key: 'G major', sections: [{ kind: 'verse', lines: [{ chords: [{ symbol: 'G' }, { symbol: 'C' }] }] }, { kind: 'chorus', lines: [{ text: 'La la', chords: [{ symbol: 'Em', at: 0 }] }] }] },
  ],
  refine: (i) => {
    let reason: string | null = null;
    const sections = i.sections?.map((sec) => {
      const lines = sec.lines?.map((l) => ({
        ...l,
        chords: l.chords?.map((c) => {
          const clean = cleanChord(c.symbol);
          if (typeof clean !== 'string') reason ??= clean.reason;
          return { ...c, symbol: typeof clean === 'string' ? clean : c.symbol };
        }),
      }));
      const planned = planLines(lines ?? []);
      if (typeof planned === 'string') reason ??= planned;
      return { ...sec, lines };
    });
    if (reason) return reason;
    const next = sections ? { ...i, sections } : i;
    return next.title === undefined ? next : { ...next, title: next.title.trim() };
  },
  apply: (state, i, ctx) => {
    let song = createSong(ctx.now, ctx.makeId);
    song = { ...song, title: i.title ?? '' };
    if (i.sections?.length) song = buildSections(song, i.sections, ctx.makeId);
    if (i.key !== undefined) song = setKey(song, i.key);
    if (i.bpm !== undefined) song = setBpm(song, i.bpm);
    if (i.sound !== undefined) song = setSound(song, i.sound);
    return { ...state, songs: [...state.songs, song] };
  },
});

export const importSong = defineAction<{ text: string; title?: string; sound?: string }>({
  name: 'importSong',
  description: 'Make a new song from text the songwriter gives: ChordPro, lyrics with [Section] tags (as Suno writes them), chords over lyrics, or plain lyrics.',
  input: objectSchema(
    { text: { type: 'string', maxLength: SONG_TEXT_MAX }, title: { type: 'string', maxLength: SONG_TITLE_MAX }, sound: { type: 'string', maxLength: SOUND_MAX } },
    ['text'],
  ),
  examples: [{ text: '[Verse 1]\nStreetlights hum', title: 'Paper Planets', sound: 'Raw acoustic folk, 96 BPM' }],
  refine: (i) => (i.text.trim() ? i : 'text: must have some words or chords.'),
  apply: (state, i, ctx) => ({ ...state, songs: [...state.songs, readSongText(i, ctx.now, ctx.makeId).song] }),
});

const optionalText = (maxLength: number) => ({ type: ['string', 'null'] as ('string' | 'null')[], maxLength });

export const setSongInfoAction = defineAction<SongOnly & { capo?: number | null; meter?: string | null; writer?: string | null; copyright?: string | null; playNote?: string | null }>({
  name: 'setSongInfo',
  description: 'Set the capo, time signature ("4/4"), writer, copyright or playing note of a song; null clears one. Chords and key are relative to the capo.',
  input: objectSchema(
    {
      songId,
      capo: { type: ['integer', 'null'], minimum: 1, maximum: CAPO_MAX },
      meter: optionalText(8),
      writer: optionalText(CREDIT_MAX),
      copyright: optionalText(CREDIT_MAX),
      playNote: optionalText(PLAY_NOTE_MAX),
    },
    ['songId'],
  ),
  examples: [{ songId: 's1', capo: 3, meter: '4/4' }, { songId: 's1', capo: null }],
  refine: (i, state) => songReason(state, i.songId) ?? (i.meter && !cleanMeter(i.meter) ? 'meter: must be a time signature such as "4/4" or "6/8".' : i),
  apply: (state, { songId: id, ...info }, ctx) => mapSong(state, id, ctx, (s) => setSongInfo(s, info)),
});

export const setBarsAction = defineAction<SongOnly & { sectionId: string; bars?: string; playNote?: string | null }>({
  name: 'setBars',
  description: 'Set a section\'s bar map, one row a line: "| Em7 | Em7(2) D/F#(2) | x2" (beats in brackets); "" clears it. playNote is one line for the player.',
  input: objectSchema({ songId, sectionId, bars: { type: 'string', maxLength: 4000 }, playNote: optionalText(PLAY_NOTE_MAX) }, ['songId', 'sectionId']),
  examples: [{ songId: 's1', sectionId: 'sec1', bars: '| G | C(2) D(2) |' }, { songId: 's1', sectionId: 'sec1', bars: '', playNote: null }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const section = findSection(song, i.sectionId);
    if (typeof section === 'string') return section;
    const read = parseBars(i.bars ?? '', beatsPerBar(song.meter));
    return read.ok ? i : `bars: "${read.bad}" is not a row of bars.`;
  },
  apply: (state, i, ctx) =>
    mapSong(state, i.songId, ctx, (s) => {
      const read = i.bars === undefined ? undefined : parseBars(i.bars, beatsPerBar(s.meter));
      return setSectionChart(s, i.sectionId, { bars: read?.ok ? read.rows : undefined, playNote: i.playNote });
    }),
});

export const setStartTimeAction = defineAction<SongOnly & { occurrenceId: string; seconds: number | null }>({
  name: 'setStartTime',
  description: 'Set when one place in the play order starts in the recording, in seconds, or null to clear it.',
  input: objectSchema({ songId, occurrenceId, seconds: { type: ['number', 'null'], minimum: 0, maximum: 7200 } }, ['songId', 'occurrenceId', 'seconds']),
  examples: [{ songId: 's1', occurrenceId: 'o2', seconds: 63 }, { songId: 's1', occurrenceId: 'o2', seconds: null }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const at = findOccurrence(song, i.occurrenceId);
    return typeof at === 'string' ? at : i;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setStartTime(s, i.occurrenceId, i.seconds)),
});

export const renameSong = defineAction<SongOnly & { title: string }>({
  name: 'renameSong',
  description: "Change a song's title.",
  input: objectSchema({ songId, title: { type: 'string', maxLength: SONG_TITLE_MAX } }, ['songId', 'title']),
  examples: [{ songId: 's1', title: 'Paper Planets' }],
  refine: (i, state) => songReason(state, i.songId) ?? { ...i, title: i.title.trim() },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => (s.title === i.title ? s : { ...s, title: i.title })),
});

export const deleteSong = defineAction<SongOnly>({
  name: 'deleteSong',
  description: 'Delete a song. It also comes off every album.',
  destructive: true,
  input: objectSchema({ songId }, ['songId']),
  examples: [{ songId: 's1' }],
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => {
    let changed = false;
    const albums = state.albums.map((a) => {
      const next = removeFromAlbum(a, i.songId);
      if (next === a) return a;
      changed = true;
      return { ...next, updatedAt: ctx.now };
    });
    return { ...state, songs: state.songs.filter((s) => s.id !== i.songId), albums: changed ? albums : state.albums };
  },
});

export const setKeyAction = defineAction<SongOnly & { key: string }>({
  name: 'setKey',
  description: 'Set a song\'s key, such as "G major" or "E minor". An empty string clears it.',
  input: objectSchema({ songId, key: { type: 'string', enum: ['', ...KEYS] } }, ['songId', 'key']),
  examples: [{ songId: 's1', key: 'E minor' }, { songId: 's1', key: '' }],
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setKey(s, i.key)),
});

export const setTempo = defineAction<SongOnly & { bpm: number | null }>({
  name: 'setTempo',
  description: "Set a song's tempo in beats per minute (30 to 300), or null to clear it.",
  input: objectSchema({ songId, bpm: { type: ['integer', 'null'], minimum: 30, maximum: 300 } }, ['songId', 'bpm']),
  examples: [{ songId: 's1', bpm: 96 }, { songId: 's1', bpm: null }],
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setBpm(s, i.bpm)),
});

export const setSoundAction = defineAction<SongOnly & { sound: string }>({
  name: 'setSound',
  description: 'Set the free-text description of how a song sounds: genre, mood, players, voice.',
  input: objectSchema({ songId, sound: { type: 'string', maxLength: SOUND_MAX } }, ['songId', 'sound']),
  examples: [{ songId: 's1', sound: 'Warm acoustic folk, soft voice' }],
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setSound(s, i.sound)),
});

export const setInstrumentalAction = defineAction<SongOnly & { on: boolean }>({
  name: 'setInstrumental',
  description: 'Mark a song as instrumental (no vocals), or not.',
  input: objectSchema({ songId, on: { type: 'boolean' } }, ['songId', 'on']),
  examples: [{ songId: 's1', on: true }],
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setInstrumental(s, i.on)),
});

export const setPlayersAction = defineAction<SongOnly & { players: { name?: string; instrument: string; qualities?: string }[] }>({
  name: 'setPlayers',
  description: `Set a song's own players (used when it has no band): an instrument prompt, optional qualities and an optional name label each. Replaces the list; [] clears it. At most ${PLAYERS_MAX}.`,
  input: objectSchema({ songId, players: playersSchema }, ['songId', 'players']),
  examples: [{ songId: 's1', players: [{ instrument: 'fingerpicked nylon guitar', qualities: 'warm, a little behind the beat' }, { instrument: 'brushed drums', name: 'Sam' }] }],
  // No trim here: the Sound tab sends each keystroke, spaces and blank rows too.
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setPlayers(s, i.players)),
});

export const setBandAction = defineAction<SongOnly & { bandId: string | null }>({
  name: 'setBand',
  description: "Set the saved band a song uses, by the band's id, or null to use the song's own players. The band's players then play the song.",
  input: objectSchema({ songId, bandId: { type: ['string', 'null'], minLength: 1, description: 'The id of a saved band, or null.' } }, ['songId', 'bandId']),
  examples: [{ songId: 's1', bandId: 'b1' }, { songId: 's1', bandId: null }],
  refine: (i, state) => {
    const reason = songReason(state, i.songId);
    if (reason) return reason;
    if (i.bandId && !(state.bands ?? []).some((b) => b.id === i.bandId)) return `bandId: no band has the id "${i.bandId}".`;
    return i;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => setBand(s, i.bandId)),
});

export const addSectionAction = defineAction<SongOnly & { kind: SectionKind; name?: string }>({
  name: 'addSection',
  description: 'Add a new section with one empty line at the end of a song.',
  input: objectSchema({ songId, kind: { type: 'string', enum: KINDS }, name: { type: 'string', maxLength: SECTION_NAME_MAX } }, ['songId', 'kind']),
  examples: [{ songId: 's1', kind: 'chorus' }, { songId: 's1', kind: 'custom', name: 'Pre-chorus' }],
  refine: (i, state) => songReason(state, i.songId) ?? (i.name === undefined ? i : { ...i, name: i.name.trim() }),
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => addSection(s, i.kind, ctx.makeId, i.name).song),
});

export const repeatChorusAction = defineAction<SongOnly>({
  name: 'repeatChorus',
  description: "Play the song's first chorus again at the end, linked so edits show in both places. Adds a chorus if there is none.",
  input: objectSchema({ songId }, ['songId']),
  examples: [{ songId: 's1' }],
  refine: (i, state) => songReason(state, i.songId) ?? i,
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => repeatChorus(s, ctx.makeId).song),
});

export const moveSection = defineAction<SongOnly & { occurrenceId: string; delta: -1 | 1 }>({
  name: 'moveSection',
  description: 'Move a section one place earlier (-1) or later (1) in the play order.',
  input: objectSchema({ songId, occurrenceId, delta: { type: 'integer', enum: [-1, 1] } }, ['songId', 'occurrenceId', 'delta']),
  examples: [{ songId: 's1', occurrenceId: 'o2', delta: -1 }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const at = findOccurrence(song, i.occurrenceId);
    if (typeof at === 'string') return at;
    return song.arrangement[at + i.delta] ? i : `That section is already ${i.delta < 0 ? 'first' : 'last'} in the play order.`;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => moveOccurrence(s, i.occurrenceId, i.delta)),
});

export const removeSection = defineAction<SongOnly & { occurrenceId: string }>({
  name: 'removeSection',
  description: 'Take one section out of the play order. Linked copies of it in other places stay.',
  destructive: true,
  input: objectSchema({ songId, occurrenceId }, ['songId', 'occurrenceId']),
  examples: [{ songId: 's1', occurrenceId: 'o3' }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const at = findOccurrence(song, i.occurrenceId);
    return typeof at === 'string' ? at : i;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => deleteOccurrence(s, i.occurrenceId)?.song ?? s),
});

export const unlinkSection = defineAction<SongOnly & { occurrenceId: string }>({
  name: 'unlinkSection',
  description: 'Give a repeated section its own copy, so edits to it no longer change the other places.',
  input: objectSchema({ songId, occurrenceId }, ['songId', 'occurrenceId']),
  examples: [{ songId: 's1', occurrenceId: 'o4' }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const at = findOccurrence(song, i.occurrenceId);
    if (typeof at === 'string') return at;
    const occ = song.arrangement[at]!;
    if (!song.sections[occ.sectionId]) return 'That part of the play order points at a section that is missing.';
    return occurrenceCount(song, occ.sectionId) < 2 ? 'That section plays only once, so it is not linked to another.' : i;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => makeUnique(s, i.occurrenceId, ctx.makeId)?.song ?? s),
});

export const renameSectionAction = defineAction<SongOnly & { sectionId: string; name: string }>({
  name: 'renameSection',
  description: 'Change a section\'s name, such as "Verse 2" or "Pre-chorus".',
  input: objectSchema({ songId, sectionId, name: { type: 'string', maxLength: SECTION_NAME_MAX } }, ['songId', 'sectionId', 'name']),
  examples: [{ songId: 's1', sectionId: 'sec2', name: 'Pre-chorus' }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const section = findSection(song, i.sectionId);
    if (typeof section === 'string') return section;
    const name = i.name.trim();
    return name ? { ...i, name } : 'The name must not be empty.';
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => renameSection(s, i.sectionId, i.name)),
});

interface LineRef extends SongOnly { sectionId: string; lineId: string }
const lineRef = { songId, sectionId, lineId };
const lineRequired = ['songId', 'sectionId', 'lineId'];

export const setLineTextAction = defineAction<LineRef & { text: string }>({
  name: 'setLineText',
  description: 'Replace the words of one line. Chords stay on their letters. A newline in the text makes more lines.',
  input: objectSchema({ ...lineRef, text: { type: 'string', maxLength: LINE_TEXT_MAX } }, [...lineRequired, 'text']),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l1', text: 'Streetlights hum like a radio song' }],
  refine: (i, state) => {
    const found = findLine(state, i);
    return typeof found === 'string' ? found : i;
  },
  apply: (state, i, ctx) =>
    mapSong(state, i.songId, ctx, (s) =>
      s.sections[i.sectionId]?.lines.find((l) => l.id === i.lineId)?.text === i.text ? s : editLineText(s, i.sectionId, i.lineId, i.text, ctx.makeId).song,
    ),
});

export const addLineAction = defineAction<SongOnly & { sectionId: string; afterLineId?: string; text?: string }>({
  name: 'addLine',
  description: 'Add a line to a section, after a given line or at the end.',
  input: objectSchema({ songId, sectionId, afterLineId: lineId, text: { type: 'string', maxLength: LINE_TEXT_MAX } }, ['songId', 'sectionId']),
  examples: [{ songId: 's1', sectionId: 'sec1' }, { songId: 's1', sectionId: 'sec1', afterLineId: 'l1', text: 'A new line' }],
  refine: (i, state) => {
    const song = findSong(state, i.songId);
    if (typeof song === 'string') return song;
    const section = findSection(song, i.sectionId);
    if (typeof section === 'string') return section;
    if (i.afterLineId !== undefined && !section.lines.some((l) => l.id === i.afterLineId)) return `No line with id "${i.afterLineId}" in that section.`;
    return i;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => addLine(s, i.sectionId, i.afterLineId, i.text ?? '', ctx.makeId)?.song ?? s),
});

export const splitLineAction = defineAction<LineRef & { at: number }>({
  name: 'splitLine',
  description: 'Split a line in two. "at" counts UTF-16 units (an emoji counts as 2) and must be the start of a letter, or the end of the line.',
  input: objectSchema({ ...lineRef, at: { type: 'integer', minimum: 0 } }, [...lineRequired, 'at']),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l1', at: 10 }],
  refine: (i, state) => {
    const found = findLine(state, i);
    if (typeof found === 'string') return found;
    return tapStops(found.line.text).includes(i.at) ? i : `at: must be the start of a letter, from 0 to ${found.line.text.length} (an emoji counts as 2).`;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => splitLineAt(s, i.sectionId, i.lineId, i.at, ctx.makeId).song),
});

export const joinLineAction = defineAction<LineRef>({
  name: 'joinLine',
  description: 'Join a line onto the end of the line before it.',
  input: objectSchema(lineRef, lineRequired),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l2' }],
  refine: (i, state) => {
    const found = findLine(state, i);
    if (typeof found === 'string') return found;
    return found.section.lines[0]?.id === i.lineId ? 'That is the first line of its section, so there is no line before it.' : i;
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => joinWithPrevious(s, i.sectionId, i.lineId)?.song ?? s),
});

export const placeChordAction = defineAction<LineRef & { offset: number; symbol: string }>({
  name: 'placeChord',
  description: 'Put a chord, such as "G" or "Em7", above a letter. "offset" counts UTF-16 units (an emoji counts as 2) and must be the start of a letter.',
  input: objectSchema({ ...lineRef, offset: { type: 'integer', minimum: 0, description: 'UTF-16 units from the start of the line: 0 is the first letter. An emoji counts as 2.' }, symbol }, [...lineRequired, 'offset', 'symbol']),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l1', offset: 0, symbol: 'G' }],
  refine: (i, state) => {
    const found = findLine(state, i);
    if (typeof found === 'string') return found;
    const clean = cleanChord(i.symbol);
    if (typeof clean !== 'string') return clean.reason;
    if (!tapStops(found.line.text).includes(i.offset)) return `offset: must be the start of a letter, from 0 to ${found.line.text.length} (an emoji counts as 2).`;
    return { ...i, symbol: clean };
  },
  apply: (state, i, ctx) =>
    mapSong(state, i.songId, ctx, (s) =>
      editLine(s, i.sectionId, i.lineId, (l) => (l.chords.some((c) => c.offset === i.offset && c.symbol === i.symbol) ? l : placeChord(l, i.offset, i.symbol, ctx.makeId).line)),
    ),
});

const chordRef = { ...lineRef, chordId };
const chordRequired = [...lineRequired, 'chordId'];
const noChord = (id: string) => `No chord with id "${id}" on that line.`;

export const changeChordAction = defineAction<LineRef & { chordId: string; symbol: string }>({
  name: 'changeChord',
  description: "Change a chord's name.",
  input: objectSchema({ ...chordRef, symbol }, [...chordRequired, 'symbol']),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l1', chordId: 'c1', symbol: 'Am' }],
  refine: (i, state) => {
    const found = findLine(state, i);
    if (typeof found === 'string') return found;
    if (!found.line.chords.some((c) => c.id === i.chordId)) return noChord(i.chordId);
    const clean = cleanChord(i.symbol);
    return typeof clean === 'string' ? { ...i, symbol: clean } : clean.reason;
  },
  apply: (state, i, ctx) =>
    mapSong(state, i.songId, ctx, (s) =>
      editLine(s, i.sectionId, i.lineId, (l) => (l.chords.some((c) => c.id === i.chordId && c.symbol === i.symbol) ? l : changeChordSymbol(l, i.chordId, i.symbol))),
    ),
});

const NUDGE_REASON = { missing: 'That chord is not on the line.', edge: 'The chord is already at the end of the line.', occupied: 'Another chord is already there.' };

export const nudgeChordAction = defineAction<LineRef & { chordId: string; dir: -1 | 1 }>({
  name: 'nudgeChord',
  description: 'Move a chord one letter left (-1) or right (1). It never lands inside an emoji or an accented letter.',
  input: objectSchema({ ...chordRef, dir: { type: 'integer', enum: [-1, 1] } }, [...chordRequired, 'dir']),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l1', chordId: 'c1', dir: 1 }],
  refine: (i, state) => {
    const found = findLine(state, i);
    if (typeof found === 'string') return found;
    if (!found.line.chords.some((c) => c.id === i.chordId)) return noChord(i.chordId);
    const r = nudgeChord(found.line, i.chordId, i.dir);
    return r.ok ? i : NUDGE_REASON[r.reason];
  },
  apply: (state, i, ctx) =>
    mapSong(state, i.songId, ctx, (s) =>
      editLine(s, i.sectionId, i.lineId, (l) => {
        const r = nudgeChord(l, i.chordId, i.dir);
        return r.ok ? r.line : l;
      }),
    ),
});

export const removeChordAction = defineAction<LineRef & { chordId: string }>({
  name: 'removeChord',
  description: 'Remove a chord from a line.',
  input: objectSchema(chordRef, chordRequired),
  examples: [{ songId: 's1', sectionId: 'sec1', lineId: 'l1', chordId: 'c1' }],
  refine: (i, state) => {
    const found = findLine(state, i);
    if (typeof found === 'string') return found;
    return found.line.chords.some((c) => c.id === i.chordId) ? i : noChord(i.chordId);
  },
  apply: (state, i, ctx) => mapSong(state, i.songId, ctx, (s) => editLine(s, i.sectionId, i.lineId, (l) => removeChord(l, i.chordId))),
});

export const songActions = [
  newSong, importSong, setSongInfoAction, setBarsAction, setStartTimeAction, renameSong, deleteSong, setKeyAction, setTempo, setSoundAction, setInstrumentalAction, setPlayersAction, setBandAction, addSectionAction, repeatChorusAction,
  moveSection, removeSection, unlinkSection, renameSectionAction, setLineTextAction, addLineAction, splitLineAction, joinLineAction,
  placeChordAction, changeChordAction, nudgeChordAction, removeChordAction,
];
