import type { RefObject } from 'react';
import { useRef } from 'react';
import type { TextLayoutEvent } from 'react-native';
import type { TextLine } from './chordLayout';

/**
 * The visual lines of a `Text`, as iOS and Android report them in
 * `onTextLayout`: each line's text, box and baseline, in the text's content
 * box. Spread the result onto the `Text`. The web build has a stand-in
 * (`textLines.web.ts`), since react-native-web has no `onTextLayout`.
 */
export function useTextLines(onLines: (lines: TextLine[]) => void, _key: string): { ref: RefObject<unknown>; onTextLayout: (e: TextLayoutEvent) => void } {
  const ref = useRef<unknown>(null);
  return {
    ref,
    onTextLayout: (e) =>
      onLines(
        e.nativeEvent.lines.map((l) => ({ text: l.text, x: l.x, y: l.y, width: l.width, height: l.height, ascender: l.ascender, capHeight: l.capHeight })),
      ),
  };
}
