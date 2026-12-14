import { contentSignature, songHelper, type Song } from '@verses-and-vinyl/domain';
import type { ChatProvider, ProviderErrorCode } from './chatProvider';
import { buildChatRequest, MAX_TURNS, type ChatTurn } from './songChatRequest';

export const EMPTY_ASK_MESSAGE = 'Tell the helper what to change.';
export const CHANGED_MESSAGE = 'The song changed while the helper was working. Try again.';
const GENERIC = "That didn't work. Try again, or word it a little differently.";

// Words that fit either provider (Anthropic or OpenRouter, epic #162).
export const ERROR_COPY: Record<ProviderErrorCode, string> = {
  rate_limited: 'The AI needs a short break. Try again in a minute.',
  too_long: 'That was too big to do in one go. Try asking for something smaller.',
  offline: 'No connection. Try again when you are online.',
  bad_key: 'Your AI key was not accepted. Check it in Settings.',
  no_credits: 'Your OpenRouter account has no credits. Add credits on openrouter.ai, or pick another provider in Settings.',
  overloaded: 'The AI is busy right now. Try again in a minute.',
  timeout: 'The helper took too long. Try again, or ask for something smaller.',
  refused: GENERIC,
  failed: GENERIC,
};

export type ChatStatus =
  | { kind: 'idle' }
  | { kind: 'sending' }
  /** `review` is null when the helper changed nothing: show the summary only. */
  | { kind: 'review'; summary: string; review: songHelper.Review | null }
  | { kind: 'error'; message: string };

export interface ChatState {
  turns: ChatTurn[];
  status: ChatStatus;
}

export const initialChat = (turns: ChatTurn[] = []): ChatState => ({ turns: turns.slice(-MAX_TURNS), status: { kind: 'idle' } });

/** The first {...} in the text, as the prototype does. */
function parseReply(text: string): unknown {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no json');
  return JSON.parse(m[0]);
}

/**
 * The words of `"summary"` in a reply that is still arriving (the reply is JSON, so the rest is not shown).
 * Returns '' until the summary starts. A half-written escape at the end waits for its next letter.
 */
export function partialSummary(text: string): string {
  const m = text.match(/"summary"\s*:\s*"/);
  if (!m) return '';
  const body = text.slice(m.index! + m[0].length);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c === '"') break;
    if (c !== '\\') {
      out += c;
      continue;
    }
    const n = body[i + 1];
    if (n === undefined) break;
    if (n === 'u') {
      const hex = body.slice(i + 2, i + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) break;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 5;
    } else {
      out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[n] ?? n;
      i += 1;
    }
  }
  return out;
}

/**
 * One request. `getSong` reads the live song, so a change made while the
 * helper works is noticed. Never throws; the result is the next chat state.
 * `onStatus` lets a screen show "sending" while the call is out.
 */
export async function sendChat(
  state: ChatState,
  ask: string,
  deps: { provider: ChatProvider; getSong: () => Song; signal?: AbortSignal; onStatus?: (s: ChatStatus) => void; /** The summary so far, each time more of it arrives. */ onSummary?: (summarySoFar: string) => void },
): Promise<ChatState> {
  const text = ask.trim();
  const fail = (message: string): ChatState => ({ turns: state.turns, status: { kind: 'error', message } });
  if (!text) return fail(EMPTY_ASK_MESSAGE);

  const base = deps.getSong();
  deps.onStatus?.({ kind: 'sending' });
  const { system, messages } = buildChatRequest(base, state.turns, text);
  let raw = '';
  const onText = deps.onSummary
    ? (delta: string) => {
        raw += delta;
        deps.onSummary!(partialSummary(raw));
      }
    : undefined;
  const result = await deps.provider.send({ system, messages, signal: deps.signal, onText });
  if (!result.ok) return fail(ERROR_COPY[result.code]);

  let parsed: songHelper.ParseResult;
  try {
    parsed = songHelper.parseProposal(parseReply(result.text), base);
  } catch {
    return fail(GENERIC);
  }
  if (!parsed.ok) return fail(GENERIC);
  if (contentSignature(deps.getSong()) !== contentSignature(base)) return fail(CHANGED_MESSAGE);

  const summary = parsed.summary || 'The helper found nothing to change.';
  const built = songHelper.buildReview(base, parsed.proposal);
  const turns = [...state.turns, { role: 'user' as const, text }, { role: 'assistant' as const, text: summary }].slice(-MAX_TURNS);
  return { turns, status: { kind: 'review', summary, review: built.changes.length ? built : null } };
}
