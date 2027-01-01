import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

/** The web build's textarea does not grow by itself (prototype `fitLyric`). The ref of a TextInput is the textarea there. */
export function useFitHeight(inputRef: RefObject<unknown>, text: string, min: number, max = Infinity): void {
  useLayoutEffect(() => {
    const fit = () => {
      const area = inputRef.current as HTMLTextAreaElement | null;
      if (!area) return;
      area.style.height = 'auto';
      area.style.height = `${Math.min(max, Math.max(min, area.scrollHeight))}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [inputRef, text, min, max]);
}
