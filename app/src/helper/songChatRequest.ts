import { songHelper, type Song } from '@verses-and-vinyl/domain';
import type { ChatMessage } from './chatProvider';

/** One finished exchange half. Users keep their request, the helper keeps its summary. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** Decision (#63): the chat sends the last 6 turns (3 exchanges). Older turns stay on the device only. */
export const MAX_TURNS = 6;

// Ported from the prototype's ASKPRE and the rules after the song JSON in runAsk.
export const SYSTEM_PROMPT =
  'You are a songwriting assistant inside a songwriting app used by young songwriters, often teens. They asked you to work on their song. They will watch each change you make and keep or skip it one by one, so do exactly what they asked, keep their voice and wording wherever you can, and leave everything else untouched. Keep it age-appropriate. Never name real artists or bands.\n\n' +
  'If the song is empty, write a full first draft from their idea: verses, a chorus, chords on the lines, and an arrangement.\n\n' +
  'Each message gives their request and the current song as JSON. Each line\'s "text" is ChordPro style: a chord in [brackets] sits right before the syllable it lands on.\n\n' +
  'Return one JSON object only, no markdown: {"summary":"1 or 2 friendly sentences on what you changed and why","song":{ the same shape }}. Rules for "song": include every section you keep, and keep the "id" of every section and line you keep, even when you edit it. New lines have no "id". A new section has a "ref" such as "n1" instead of an "id", and "arrangement" uses that ref. "arrangement" lists section ids or refs in play order and may repeat one. "key" is "" or a key like "G major", "E minor", "F# minor", "Bb major". "bpm" is a number or "". If nothing should change, return the song exactly as given and say why in "summary".';

export function buildChatRequest(song: Song, turns: ChatTurn[], ask: string): { system: string; messages: ChatMessage[] } {
  // The API wants the first message to be the user's: windowing can cut an exchange in half.
  const windowed = turns.slice(-MAX_TURNS);
  const start = windowed.findIndex((t) => t.role === 'user');
  const earlier: ChatMessage[] = (start < 0 ? [] : windowed.slice(start)).map((t) => ({ role: t.role, content: t.text }));
  const latest: ChatMessage = {
    role: 'user',
    content: `Their request: "${ask}"\n\nThe song as JSON:\n${JSON.stringify(songHelper.songForModel(song))}`,
  };
  return { system: SYSTEM_PROMPT, messages: [...earlier, latest] };
}
