import type { Album } from '../albums';
import type { Band } from '../bands';
import type { IdFactory, Song } from '../types';
import type { JsonSchema } from './schema';

/** What an action can read or change. Both lists keep their order. */
export interface AppState {
  songs: Song[];
  albums: Album[];
  /** The saved bands (epic #211). Optional, so callers with no bands need not pass them. */
  bands?: Band[];
}

/** The things an action may not decide for itself: the time and new ids. */
export interface ActionCtx {
  now: number;
  makeId: IdFactory;
}

export type Validation<I> = { ok: true; input: I } | { ok: false; reason: string };

/**
 * One change the app can make. The screens and the song helper both go through
 * this list (docs/plans/2026-12-12-albums-and-app-helper.md, "Action catalog").
 * `validate` never throws. `apply` never throws for an input that passed
 * `validate` on the same state, and never changes the state it is given.
 */
export interface Action<I> {
  name: string;
  /** Prompt text for the model: do not reword it without a reason. */
  description: string;
  input: JsonSchema;
  /** Each one passes `input`. */
  examples: I[];
  validate(raw: unknown, state: AppState): Validation<I>;
  apply(state: AppState, input: I, ctx: ActionCtx): AppState;
  /** Delete actions: they start as Skip in a review. */
  destructive?: boolean;
}
