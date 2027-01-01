import type { RefObject } from 'react';

/** iOS and Android grow a multiline field by themselves. The web build does not: `fitHeight.web.ts`. */
export function useFitHeight(_inputRef: RefObject<unknown>, _text: string, _min: number, _max?: number): void {}
