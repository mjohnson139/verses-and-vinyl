/**
 * Proposals (epic #137, R4): what the app helper hands to the review list, and how the kept rows are applied.
 * A row is one catalog action that the songwriter keeps or skips. Pure: no clock and no id source of its own.
 */
import { displayTitle } from '../song';
import type { ID, Song } from '../types';
import { actionByName, runCatalogAction } from './index';
import type { ActionCtx, AppState } from './types';

export interface ProposalRow {
  id: string;
  name: string;
  input: unknown;
  /** The line the review list shows. */
  summary: string;
  destructive: boolean;
  /** Starts true, or false for a destructive row. */
  keep: boolean;
  /** The ids the helper's draft run made for this row, in order. Apply makes the same ids again. */
  madeIds: ID[];
}

type Fields = Record<string, unknown>;

const q = (text: string) => `"${text}"`;
const short = (text: string, max = 40) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function songTitle(state: AppState, id: unknown): string {
  const s = state.songs.find((x) => x.id === id);
  return s ? q(displayTitle(s)) : 'a song';
}
function albumName(state: AppState, id: unknown): string {
  const a = state.albums.find((x) => x.id === id);
  return a ? q(a.name) : 'an album';
}
function songOf(state: AppState, id: unknown): Song | undefined {
  return state.songs.find((s) => s.id === id);
}
function sectionName(state: AppState, i: Fields): string {
  const song = songOf(state, i.songId);
  const byOccurrence = song?.arrangement.find((o) => o.id === i.occurrenceId);
  const section = song?.sections[str(byOccurrence?.sectionId ?? i.sectionId)];
  return section ? q(section.name) : 'a section';
}
function lineText(state: AppState, i: Fields): string {
  const text = songOf(state, i.songId)?.sections[str(i.sectionId)]?.lines.find((l) => l.id === i.lineId)?.text;
  return text ? q(short(text)) : 'a line';
}
function chordSymbol(state: AppState, i: Fields): string {
  const line = songOf(state, i.songId)?.sections[str(i.sectionId)]?.lines.find((l) => l.id === i.lineId);
  return line?.chords.find((c) => c.id === i.chordId)?.symbol ?? 'a chord';
}

/** A short plain-English line for the review list. Never throws; an odd input gets a plain fallback. */
export function describeAction(name: string, input: unknown, state: AppState): string {
  try {
    const i = (typeof input === 'object' && input !== null ? input : {}) as Fields;
    return describe(name, i, state) || fallback(name);
  } catch {
    return fallback(name);
  }
}

const fallback = (name: string) => `Change: ${name}`;

function describe(name: string, i: Fields, state: AppState): string {
  const song = () => songTitle(state, i.songId);
  const album = () => albumName(state, i.albumId);
  switch (name) {
    case 'newSong': {
      const bits = [i.key ? `in ${str(i.key)}` : '', typeof i.bpm === 'number' ? `at ${i.bpm} bpm` : '', i.sound ? `sound: ${q(short(str(i.sound)))}` : ''].filter(Boolean);
      return `Start a new song${i.title ? ` called ${q(str(i.title))}` : ''}${bits.length ? ` (${bits.join(', ')})` : ''}`;
    }
    case 'renameSong': return `Rename ${song()} to ${q(str(i.title))}`;
    case 'deleteSong': return `Delete the song ${song()}`;
    case 'setKey': return i.key ? `Set the key of ${song()} to ${str(i.key)}` : `Clear the key of ${song()}`;
    case 'setTempo': return typeof i.bpm === 'number' ? `Set the tempo of ${song()} to ${i.bpm} bpm` : `Clear the tempo of ${song()}`;
    case 'setSound': return i.sound ? `Set the sound of ${song()} to ${q(short(str(i.sound), 60))}` : `Clear the sound of ${song()}`;
    case 'setInstrumental': return i.on ? `Mark ${song()} as instrumental` : `Mark ${song()} as having vocals`;
    case 'addSection': return `Add ${i.name ? q(str(i.name)) : `a ${str(i.kind)}`} section to ${song()}`;
    case 'repeatChorus': return `Repeat the chorus at the end of ${song()}`;
    case 'moveSection': return `Move ${sectionName(state, i)} ${i.delta === -1 ? 'earlier' : 'later'} in ${song()}`;
    case 'removeSection': return `Take ${sectionName(state, i)} out of the play order of ${song()}`;
    case 'unlinkSection': return `Give ${sectionName(state, i)} in ${song()} its own copy`;
    case 'renameSection': return `Rename ${sectionName(state, i)} in ${song()} to ${q(str(i.name))}`;
    case 'setLineText': return `Change the line ${lineText(state, i)} in ${song()} to ${q(short(str(i.text)))}`;
    case 'addLine': return `Add a line${i.text ? ` ${q(short(str(i.text)))}` : ''} to ${sectionName(state, i)} in ${song()}`;
    case 'splitLine': return `Split the line ${lineText(state, i)} in ${song()}`;
    case 'joinLine': return `Join the line ${lineText(state, i)} to the line before it in ${song()}`;
    case 'placeChord': return `Put the chord ${str(i.symbol)} on the line ${lineText(state, i)} in ${song()}`;
    case 'changeChord': return `Change the chord ${chordSymbol(state, i)} to ${str(i.symbol)} in ${song()}`;
    case 'nudgeChord': return `Move the chord ${chordSymbol(state, i)} ${i.dir === -1 ? 'left' : 'right'} in ${song()}`;
    case 'removeChord': return `Remove the chord ${chordSymbol(state, i)} from ${song()}`;
    case 'createAlbum': {
      const n = Array.isArray(i.songIds) ? i.songIds.length : 0;
      return `Make the album ${q(str(i.name))}${n ? ` with ${plural(n, 'song')}` : ''}`;
    }
    case 'renameAlbum': return `Rename the album ${album()} to ${q(str(i.name))}`;
    case 'setAlbumColor': return `Make the album ${album()} ${str(i.color)}`;
    case 'addToAlbum': {
      const ids = Array.isArray(i.songIds) ? i.songIds : [];
      const what = ids.length === 1 ? songTitle(state, ids[0]) : plural(ids.length, 'song');
      return `Put ${what} on ${album()}${typeof i.at === 'number' ? ` at track ${i.at + 1}` : ''}`;
    }
    case 'removeFromAlbum': return `Take ${songTitle(state, i.songId)} off ${album()}`;
    case 'moveTrack': return `Move ${songTitle(state, i.songId)} to track ${typeof i.to === 'number' ? i.to + 1 : '?'} on ${album()}`;
    case 'deleteAlbum': return `Delete the album ${album()}`;
    default: return '';
  }
}

/** A row for one valid action. `state` is the state the action will run on (it names the songs and albums). */
export function makeRow(id: string, name: string, input: unknown, state: AppState, madeIds: ID[] = []): ProposalRow {
  const destructive = actionByName(name)?.destructive === true;
  return { id, name, input, summary: describeAction(name, input, state), destructive, keep: !destructive, madeIds };
}

export interface ApplyResult {
  state: AppState;
  applied: string[];
  failed: { id: string; reason: string }[];
}

/**
 * Runs the kept rows in order, each checked again on the state it will meet. A row that now fails (for example it
 * names an album that a skipped row would have made) is skipped and reported. Skip all gives back the same state.
 * One result, so the caller records one undo step.
 */
export function applyProposal(state: AppState, rows: readonly ProposalRow[], ctx: ActionCtx): ApplyResult {
  let current = state;
  const applied: string[] = [];
  const failed: { id: string; reason: string }[] = [];
  for (const row of rows) {
    if (!row.keep) continue;
    const replay = [...row.madeIds];
    // The draft made these ids; make them again so later rows that name them still work.
    const makeId = () => replay.shift() ?? ctx.makeId();
    const out = runCatalogAction(current, row.name, row.input, { now: ctx.now, makeId });
    if (out.ok) {
      current = out.state;
      applied.push(row.id);
    } else {
      failed.push({ id: row.id, reason: out.reason });
    }
  }
  return { state: current, applied, failed };
}
