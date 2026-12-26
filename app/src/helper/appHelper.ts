/**
 * The ask loop of the app helper (epic #137, #147, docs/plans/2026-12-12-albums-and-app-helper.md "Ask, propose, review").
 * The model gets read tools and the catalog's change tools. A read tool runs at once on the draft. A change tool is
 * checked by the catalog, applied to the draft only, and becomes one row of a proposal. Nothing here touches the real
 * state or the store: the review (#148) applies the kept rows.
 */
import {
  actionByName, catalogTools, cutText, displayTitle, makeRow, songSummary, summaryText,
  type AppState, type IdFactory, type ProposalRow,
} from '@verses-and-vinyl/domain';
import { APP_HELPER_SYSTEM } from './appHelperPrompt';
import { isReadTool, READ_TOOLS, runReadTool } from './appHelperRead';
import type { ProviderErrorCode, ToolCall, ToolProvider, ToolResult, ToolTurn } from './chatProvider';

export const MAX_TURNS = 8;
/** The library summary lists this many songs at most, so a huge library cannot blow the request. */
export const SUMMARY_SONGS_MAX = 400;
const SUMMARY_ALBUMS_MAX = 100;
/** More changes than this in one ask is not a proposal a person can review. */
export const MAX_ROWS = 200;
export const OUT_OF_TURNS_NOTE = 'I ran out of steps, so this list may be missing something.';

/** The catalog's band actions, which the helper does not have until it supports bands (#217). */
const HELD_BACK = new Set(['createBand', 'renameBand', 'setBandPlayers', 'deleteBand']);
const helperTools = () => catalogTools().filter((t) => !HELD_BACK.has(t.name));
const helperAction = (name: string) => (HELD_BACK.has(name) ? undefined : actionByName(name));

export interface AskArgs {
  ask: string;
  state: AppState;
  provider: ToolProvider;
  now: number;
  makeId: IdFactory;
  signal?: AbortSignal;
  /** The helper's words of the turn running now, each time more arrive. A new turn starts again from empty. */
  onText?: (textSoFar: string) => void;
  maxTurns?: number;
  /** When each song was made, by song id, for the "new" view of listSongs. */
  createdAt?: Record<string, number>;
  /** Songs that could not be read (a damaged file): the first message says so. */
  unreadable?: number;
}

export type AskResult =
  | { ok: true; text: string; rows: ProposalRow[]; dropped: { name: string; reason: string }[]; draft: AppState; base: AppState }
  | { ok: false; code: ProviderErrorCode | 'aborted' };

export const TITLE_MAX = 80;
export const ASK_MAX = 2000;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The first message: the ask, and the library as titles with ids and one-line summaries. Not whole songs. */
export function buildAskMessage(ask: string, state: AppState, unreadable = 0): string {
  const songs = state.songs.slice(0, SUMMARY_SONGS_MAX).map((s) => {
    const sum = songSummary(s);
    const first = sum.firstLine ? ` | "${oneLine(sum.firstLine)}"` : '';
    return `- ${s.id} | ${cutText(oneLine(displayTitle(s)), TITLE_MAX)} | ${summaryText(sum)}${first}`;
  });
  const moreSongs = state.songs.length - songs.length;
  const albums = state.albums.slice(0, SUMMARY_ALBUMS_MAX).map((a) => `- ${a.id} | ${cutText(oneLine(a.name), TITLE_MAX)} | ${a.trackIds.length} ${a.trackIds.length === 1 ? 'song' : 'songs'}`);
  const moreAlbums = state.albums.length - albums.length;
  return [
    `The songwriter asks: ${cutText(ask, ASK_MAX)}`,
    '',
    `Songs (${state.songs.length}):`,
    ...(unreadable > 0 ? [`${unreadable} ${unreadable === 1 ? 'song' : 'songs'} could not be read.`] : []),
    ...(songs.length ? songs : ['(none)']),
    ...(moreSongs > 0 ? [`...and ${moreSongs} more songs. Use listSongs to see them.`] : []),
    '',
    `Albums (${state.albums.length}):`,
    ...(albums.length ? albums : ['(none)']),
    ...(moreAlbums > 0 ? [`...and ${moreAlbums} more albums. Use listAlbums to see them.`] : []),
  ].join('\n');
}

/** Ids that a change made, so the model can name them in the next call. */
function newIds(before: AppState, after: AppState): string[] {
  const out: string[] = [];
  const oldAlbums = new Set(before.albums.map((a) => a.id));
  for (const a of after.albums) if (!oldAlbums.has(a.id)) out.push(`New album id: ${a.id}`);
  const oldSongs = new Map(before.songs.map((s) => [s.id, s]));
  for (const s of after.songs) {
    const old = oldSongs.get(s.id);
    if (old === s) continue;
    if (!old) out.push(`New song id: ${s.id}`);
    const known = new Set<string>();
    for (const sec of Object.values(old?.sections ?? {})) {
      known.add(sec.id);
      for (const l of sec.lines) {
        known.add(l.id);
        for (const c of l.chords) known.add(c.id);
      }
    }
    for (const sec of Object.values(s.sections)) {
      if (!known.has(sec.id)) out.push(`New section id: ${sec.id}`);
      for (const l of sec.lines) {
        if (!known.has(l.id)) out.push(`New line id: ${l.id} (in section ${sec.id})`);
        for (const c of l.chords) if (!known.has(c.id)) out.push(`New chord id: ${c.id}`);
      }
    }
    for (const o of s.arrangement) if (!old?.arrangement.some((x) => x.id === o.id)) out.push(`New play-order id: ${o.id}`);
  }
  return out.slice(0, 30);
}

/** Runs one ask. Never changes `state`; never throws. */
export async function askHelper(args: AskArgs): Promise<AskResult> {
  try {
    return await runAsk(args);
  } catch {
    return { ok: false, code: 'failed' };
  }
}

async function runAsk(args: AskArgs): Promise<AskResult> {
  const { ask, state, provider, now, makeId, signal, maxTurns = MAX_TURNS } = args;
  const tools = [...READ_TOOLS, ...helperTools()];
  const turns: ToolTurn[] = [{ role: 'user', text: buildAskMessage(ask, state, args.unreadable) }];
  const rows: ProposalRow[] = [];
  const dropped: { name: string; reason: string }[] = [];
  let draft = state;
  let text = '';

  function change(call: ToolCall, name: string): ToolResult {
    const fail = (reason: string): ToolResult => {
      dropped.push({ name: name.slice(0, 80), reason });
      return { id: call.id, content: `Not proposed: ${reason}`, isError: true };
    };
    const action = helperAction(name);
    if (!action) return fail(`There is no tool called "${name.slice(0, 80)}".`);
    if (rows.length >= MAX_ROWS) return fail(`Too many changes in one ask (the most is ${MAX_ROWS}).`);
    const v = action.validate(call.input, draft);
    if (!v.ok) return fail(v.reason);
    const made: string[] = [];
    const next = action.apply(draft, v.input, { now, makeId: () => { const id = makeId(); made.push(id); return id; } });
    if (next === draft) return { id: call.id, content: 'Nothing would change, so this was not proposed.' };
    const row = makeRow(`r${rows.length + 1}`, name, v.input, draft, made);
    rows.push(row);
    const ids = newIds(draft, next);
    draft = next;
    return { id: call.id, content: [`Proposed: ${row.summary}`, ...ids].join('\n') };
  }

  function answer(call: ToolCall): ToolResult {
    try {
      const name = typeof call.name === 'string' ? call.name : '';
      if (isReadTool(name)) {
        const r = runReadTool(name, call.input, draft, { now, createdAt: args.createdAt });
        return r.ok ? { id: call.id, content: r.text } : { id: call.id, content: r.reason, isError: true };
      }
      return change(call, name);
    } catch {
      return { id: call.id, content: 'That call could not be handled.', isError: true };
    }
  }

  for (let turn = 0; turn < maxTurns; turn++) {
    if (signal?.aborted) return { ok: false, code: 'aborted' };
    let soFar = '';
    const onText = args.onText ? (delta: string) => args.onText!((soFar += delta)) : undefined;
    args.onText?.('');
    const reply = await provider.sendTools({ system: APP_HELPER_SYSTEM, turns, tools, signal, onText });
    if (!reply.ok) return { ok: false, code: signal?.aborted ? 'aborted' : reply.code };
    // A reply that was cut off or refused may hold half a call: run none of it.
    if (reply.stop === 'refused') return { ok: false, code: 'refused' };
    if (reply.stop === 'too_long') return { ok: false, code: 'too_long' };
    text = reply.text;
    turns.push({ role: 'assistant', text: reply.text, toolCalls: reply.toolCalls, raw: reply.raw });
    if (reply.toolCalls.length === 0) return { ok: true, text, rows, dropped, draft, base: state };
    // Every answer for this turn goes back in one message.
    turns.push({ role: 'tool', results: reply.toolCalls.map(answer) });
  }
  return { ok: true, text: [text, OUT_OF_TURNS_NOTE].filter(Boolean).join(' '), rows, dropped, draft, base: state };
}
