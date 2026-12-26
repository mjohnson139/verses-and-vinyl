/** The band actions (epic #211). Each one wraps the band function of the same job. */
import { BAND_NAME_MAX, cleanBandName, createBand, deleteBand, renameBand, setBand, setBandPlayers, type Band } from '../bands';
import { touch } from '../song';
import type { ID, Player } from '../types';
import { defineAction, idField, mapSong, objectSchema, playersSchema, findSong } from './define';
import type { ActionCtx, AppState } from './types';

const bandId = idField('The id of the band.');
const name = { type: 'string' as const, maxLength: BAND_NAME_MAX };

interface BandOnly { bandId: string }

const bandReason = (state: AppState, id: ID) => ((state.bands ?? []).some((b) => b.id === id) ? null : `bandId: no band has the id "${id}".`);

/** Changes one band. A band that comes back as the same object is not touched. */
function mapBand(state: AppState, id: ID, ctx: ActionCtx, fn: (band: Band) => Band): AppState {
  let changed = false;
  const bands = (state.bands ?? []).map((b) => {
    if (b.id !== id) return b;
    const next = fn(b);
    if (next === b) return b;
    changed = true;
    return { ...next, updatedAt: ctx.now };
  });
  return changed ? { ...state, bands } : state;
}

export const createBandAction = defineAction<{ name: string; players?: Player[]; songId?: string }>({
  name: 'createBand',
  description: 'Save a band: a name and its players. With songId, that song also starts to use the band.',
  input: objectSchema({ name, players: playersSchema, songId: idField('The id of a song that will use the band.') }, ['name']),
  examples: [{ name: 'The Porch', players: [{ instrument: 'banjo', qualities: 'bright' }] }, { name: 'The Porch', songId: 's1' }],
  refine: (i, state) => {
    const clean = cleanBandName(i.name);
    if (!clean) return 'name: must not be empty.';
    const song = i.songId === undefined ? null : findSong(state, i.songId);
    return typeof song === 'string' ? song : { ...i, name: clean };
  },
  apply: (state, i, ctx) => {
    const band = createBand(i.name, ctx.now, { players: i.players, makeId: ctx.makeId });
    if (!band) return state;
    const next = { ...state, bands: [...(state.bands ?? []), band] };
    return i.songId === undefined ? next : mapSong(next, i.songId, ctx, (s) => setBand(s, band.id));
  },
});

export const renameBandAction = defineAction<BandOnly & { name: string }>({
  name: 'renameBand',
  description: "Change a saved band's name.",
  input: objectSchema({ bandId, name }, ['bandId', 'name']),
  examples: [{ bandId: 'b1', name: 'The Porch' }],
  refine: (i, state) => bandReason(state, i.bandId) ?? (cleanBandName(i.name) ? { ...i, name: cleanBandName(i.name) } : 'name: must not be empty.'),
  apply: (state, i, ctx) => mapBand(state, i.bandId, ctx, (b) => renameBand(b, i.name)),
});

export const setBandPlayersAction = defineAction<BandOnly & { players: Player[] }>({
  name: 'setBandPlayers',
  description: "Replace a saved band's players. Every song that uses the band changes with it.",
  input: objectSchema({ bandId, players: playersSchema }, ['bandId', 'players']),
  examples: [{ bandId: 'b1', players: [{ instrument: 'brushed drums', name: 'Sam' }] }],
  // No trim here: the Band card sends each keystroke, spaces and blank rows too.
  refine: (i, state) => bandReason(state, i.bandId) ?? i,
  apply: (state, i, ctx) => mapBand(state, i.bandId, ctx, (b) => setBandPlayers(b, i.players)),
});

/** `state.songs` must hold the real songs that use the band: each one gets a copy of its players (R5). */
export const deleteBandAction = defineAction<BandOnly>({
  name: 'deleteBand',
  description: 'Delete a saved band. Each song that used it gets a copy of its players, so its sound stays the same.',
  input: objectSchema({ bandId }, ['bandId']),
  examples: [{ bandId: 'b1' }],
  destructive: true,
  refine: (i, state) => bandReason(state, i.bandId) ?? i,
  apply: (state, i, ctx) => {
    const out = deleteBand(state.songs, state.bands ?? [], i.bandId);
    const changed = new Set(out.changedSongIds);
    return { ...state, songs: out.songs.map((s) => (changed.has(s.id) ? touch(s, ctx.now) : s)), bands: out.bands };
  },
});

export const bandActions = [createBandAction, renameBandAction, setBandPlayersAction, deleteBandAction];
