import type { Song } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import { getChatProvider } from './chatProviderFor';
import { chordIdeaSymbols, lineChoices, runTool } from './songTools';
import type { ToolName, ToolResults } from './songTools';

/** The chords the helper made for one line, for the chord picker's "Helper ideas" row. */
export interface ChordIdeasForLine {
  lineId: string;
  /** The line's text when the ideas were made; the ideas show only while the line still reads the same. */
  text: string;
  symbols: string[];
}

/** The last word of a line, lower case, for the Rhymes field (prototype `openHelper`). */
export const lastWordOf = (text: string): string => (text.match(/([A-Za-z'’-]+)[^A-Za-z]*$/)?.[1] ?? '').toLowerCase();

/**
 * State for the four tools: each tool's last result, the one running, and the last error.
 * `lastLineId` is the line the songwriter last tapped; it starts the Rhymes word and the Chord ideas line.
 */
export function useHelperTools(opts: { open: boolean; getSong: () => Song; lastLineId: string | null; onChordIdeas: (ideas: ChordIdeasForLine | null) => void }) {
  const { open, getSong, lastLineId, onChordIdeas } = opts;
  const [results, setResults] = useState<Partial<ToolResults>>({});
  const [busy, setBusy] = useState<ToolName | null>(null);
  const [error, setError] = useState<{ tool: ToolName; message: string } | null>(null);
  const [word, setWord] = useState('');
  const [lineId, setLineId] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const songRef = useRef(getSong);
  useEffect(() => {
    songRef.current = getSong;
  });

  // Each opening starts from the line the songwriter tapped last, as the prototype does.
  useEffect(() => {
    if (!open || !lastLineId) return;
    const choice = lineChoices(songRef.current()).find((c) => c.lineId === lastLineId);
    if (!choice) return;
    setLineId(choice.lineId);
    setWord((w) => w || lastWordOf(choice.text));
  }, [open, lastLineId]);
  useEffect(() => () => abort.current?.abort(), []);

  const choices = lineChoices(getSong());
  const chosen = choices.find((c) => c.lineId === lineId) ?? choices[0] ?? null;

  const run = async (tool: ToolName, wordOverride?: string) => {
    if (busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(tool);
    setError(null);
    const outcome = await runTool(tool, getSong(), { word: wordOverride ?? word, lineId: chosen?.lineId }, { provider: getChatProvider(), signal: controller.signal });
    abort.current = null;
    setBusy(null);
    if (controller.signal.aborted) return;
    if (!outcome.ok) return setError({ tool, message: outcome.message });
    setResults((r) => ({ ...r, [tool]: outcome.result }));
    if (tool === 'chords') {
      const r = outcome.result as ToolResults['chords'];
      onChordIdeas({ lineId: r.lineId, text: choices.find((c) => c.lineId === r.lineId)?.text ?? '', symbols: chordIdeaSymbols(r) });
    }
  };
  const cancel = () => abort.current?.abort();
  const moveLine = (d: -1 | 1) => {
    if (!chosen) return;
    const i = choices.indexOf(chosen) + d;
    setLineId((choices[Math.max(0, Math.min(choices.length - 1, i))] as (typeof choices)[number]).lineId);
  };
  return { results, busy, error, word, setWord, chosen, canPrev: !!chosen && choices.indexOf(chosen) > 0, canNext: !!chosen && choices.indexOf(chosen) < choices.length - 1, moveLine, run, cancel };
}
