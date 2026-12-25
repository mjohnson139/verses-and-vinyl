/**
 * The action catalog (epic #137): every change the app can make, as data.
 * Screens and the song helper both go through `runCatalogAction`.
 */
import { albumActions } from './albumActions';
import { bandActions } from './bandActions';
import { songActions } from './songActions';
import type { JsonSchema } from './schema';
import type { Action, ActionCtx, AppState } from './types';

export type { Action, ActionCtx, AppState, Validation } from './types';
export { checkSchema, type JsonSchema, type JsonType } from './schema';
export * from './proposal';
export { SONG_TITLE_MAX, LINE_TEXT_MAX } from './define';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the list holds actions with different inputs
export const CATALOG: readonly Action<any>[] = [...songActions, ...albumActions, ...bandActions];

const BY_NAME = new Map<string, Action<unknown>>(CATALOG.map((a) => [a.name, a]));

export function actionByName(name: string): Action<unknown> | undefined {
  return BY_NAME.get(name);
}

/** Validates, then applies. A bad name or input gives a reason and changes nothing. */
export function runCatalogAction(state: AppState, name: string, raw: unknown, ctx: ActionCtx): { ok: true; state: AppState } | { ok: false; reason: string } {
  const action = typeof name === 'string' ? actionByName(name) : undefined;
  if (!action) return { ok: false, reason: `There is no action called "${String(name).slice(0, 80)}".` };
  const v = action.validate(raw, state);
  return v.ok ? { ok: true, state: action.apply(state, v.input, ctx) } : { ok: false, reason: v.reason };
}

/** The catalog in Anthropic's tool format: one tool for each action. */
export function catalogTools(): { name: string; description: string; input_schema: JsonSchema }[] {
  return CATALOG.map((a) => ({ name: a.name, description: a.description, input_schema: a.input }));
}
