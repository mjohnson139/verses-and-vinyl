/** The one rule for every AI entry point: the switch is on and a key is saved. */
export const helperEnabled = (state: { enabled: boolean; keyTail: string | null }): boolean => state.enabled && state.keyTail !== null;
