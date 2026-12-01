import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import type { TextLine } from './chordLayout';

/**
 * Web stand-in for `onTextLayout` (react-native-web has none), for the e2e
 * build only: reads each letter's box from the DOM and groups letters into
 * visual lines. Like Android it leaves trailing spaces out of a line's width.
 * Baseline and cap height are estimates from the font size; the web build
 * is never shipped.
 */
export function useTextLines(onLines: (lines: TextLine[]) => void, key: string): { ref: RefObject<unknown>; onTextLayout?: undefined } {
  const ref = useRef<unknown>(null);
  const latest = useRef(onLines);
  useLayoutEffect(() => {
    latest.current = onLines;
  });
  useLayoutEffect(() => {
    const el = ref.current as HTMLElement | null;
    if (!el) return;
    const run = () => latest.current(domLines(el));
    run();
    const observer = new ResizeObserver(run);
    observer.observe(el);
    return () => observer.disconnect();
  }, [key]);
  return { ref };
}

interface Building {
  text: string;
  left: number;
  right: number;
  top: number;
  height: number;
}

function domLines(el: HTMLElement): TextLine[] {
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const padTop = parseFloat(style.paddingTop) || 0;
  const padLeft = parseFloat(style.paddingLeft) || 0;
  const fontSize = parseFloat(style.fontSize) || 17;
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.2;
  const lines: Building[] = [];
  let cur: Building | null = null;
  let breakNext = true;
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue ?? '';
    let i = 0;
    for (const ch of value) {
      const end = i + ch.length;
      if (ch === '\n') {
        if (cur) cur.text += ch;
        breakNext = true;
        i = end;
        continue;
      }
      range.setStart(node, i);
      range.setEnd(node, end);
      const r = range.getClientRects()[0] ?? range.getBoundingClientRect();
      if (breakNext || !cur || Math.abs(r.top - cur.top) > lineHeight / 2) {
        cur = { text: '', left: r.left, right: r.left, top: r.top, height: r.height };
        lines.push(cur);
        breakNext = false;
      }
      cur.text += ch;
      if (!/\s/u.test(ch)) cur.right = Math.max(cur.right, r.right);
      cur.left = Math.min(cur.left, r.left);
      i = end;
    }
  }
  const capHeight = fontSize * 0.7;
  if (!lines.length) return [{ text: '', x: 0, y: 0, width: 0, height: lineHeight, ascender: lineHeight / 2 + fontSize * 0.35, capHeight }];
  return lines.map((l) => {
    const lineTop = l.top - (lineHeight - l.height) / 2;
    return {
      text: l.text,
      x: l.left - box.left - padLeft,
      y: lineTop - box.top - padTop,
      width: l.right - l.left,
      height: lineHeight,
      ascender: l.top - lineTop + l.height * 0.8,
      capHeight,
    };
  });
}
