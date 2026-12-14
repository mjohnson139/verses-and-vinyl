import type { Provider } from './settings';

/**
 * The one rule for every AI entry point: the switch is on and a key is saved for the selected provider.
 * OpenRouter also needs a picked model (epic #162).
 */
export const helperEnabled = (state: { enabled: boolean; keyTail: string | null; provider?: Provider; model?: string | null }): boolean =>
  state.enabled && state.keyTail !== null && (state.provider !== 'openrouter' || !!state.model);
