// The helper's four tools, ported from prototype/index.html: HTABS, PRE, buildPrompt, cleanRes, runTool and ideasRow.
// Pure: no React, no network. A tool reads the song and shows a result; it never writes a lyric line.
import { toChordPro, type Song } from '@verses-and-vinyl/domain';
import type { ChatProvider, ChatRequest, ModelTier } from './chatProvider';
import { ERROR_COPY } from './songChat';

export type ToolName = 'feedback' | 'rhymes' | 'lines' | 'chords';

/** The helper's tabs in the prototype's order, without the parked Sound tab. */
export const HELPER_TABS = [
  { key: 'ask', label: 'Ask' },
  { key: 'feedback', label: 'Feedback' },
  { key: 'rhymes', label: 'Rhymes' },
  { key: 'lines', label: 'Line check' },
  { key: 'chords', label: 'Chord ideas' },
] as const;
export type HelperTab = (typeof HELPER_TABS)[number]['key'];

/** Rhymes is a small look-up, so it uses the fast model (prototype: modelTier 'quick'). */
export const TOOL_TIER: Record<ToolName, ModelTier> = { feedback: 'default', rhymes: 'fast', lines: 'default', chords: 'default' };
/** Thinking tokens count toward the limit, so these are roomy: the chat's 16000 for Sonnet, 8000 for Haiku. */
export const TOOL_MAX_TOKENS: Record<ModelTier, number> = { default: 16000, fast: 8000 };

export const PRE =
  'You are a friendly songwriting helper inside a songwriting app used by young songwriters, often teens. The songwriter owns every word: never write new lyric lines, never rewrite a line, never suggest replacement lyrics. Be warm, specific, plain-spoken and age-appropriate. Reply with one JSON object only: no markdown, no text before or after it.\n\n';

export const TOOL_COPY = {
  needWord: 'Type a word first',
  needLines: 'Write a few lines first',
  needLine: 'Tap a line first',
  feedbackIntro: "Claude reads your song and tells you what's working, plus a couple of things to think about. It never rewrites your lines.",
  rhymesIntro: 'Your rhyming dictionary. Type a word, then tap any result to keep exploring from there.',
  linesIntro: 'Counts the syllables in each line and points out spots where the rhythm bumps. Repeated sections are checked once.',
  chordsIntro: 'Pick a line and get a few chord ideas. They also show up in the chord picker under Helper ideas, so you can place them yourself.',
  runLabel: { feedback: 'Get feedback', rhymes: 'Find rhymes', lines: 'Check my lines', chords: 'Suggest chords' } as Record<ToolName, string>,
  again: 'Ask again',
  thinking: 'Thinking…',
} as const;

// ---------- the song, as lines ----------

export interface LineChoice {
  sectionId: string;
  lineId: string;
  text: string;
  name: string;
}
export interface SectionLines {
  name: string;
  lines: string[];
}

/** Prototype `lineChoices`: every written line, each section once, in play order. */
export function lineChoices(song: Song): LineChoice[] {
  const seen = new Set<string>();
  const out: LineChoice[] = [];
  for (const o of song.arrangement) {
    if (seen.has(o.sectionId)) continue;
    seen.add(o.sectionId);
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    for (const l of sec.lines) if (l.text.trim()) out.push({ sectionId: sec.id, lineId: l.id, text: l.text, name: sec.name });
  }
  return out;
}

/** Prototype `uniqueSections`: each section once, written lines only. */
export function uniqueSections(song: Song): SectionLines[] {
  const seen = new Set<string>();
  const out: SectionLines[] = [];
  for (const o of song.arrangement) {
    if (seen.has(o.sectionId)) continue;
    seen.add(o.sectionId);
    const sec = song.sections[o.sectionId];
    if (!sec) continue;
    const lines = sec.lines.filter((l) => l.text.trim());
    if (lines.length) out.push({ name: sec.name, lines: lines.map((l) => l.text) });
  }
  return out;
}

// ---------- results ----------

export interface FeedbackResult {
  strengths: string[];
  questions: string[];
  tip: string;
}
export interface RhymesResult {
  word: string;
  perfect: string[];
  near: string[];
  related: string[];
}
export interface LineCheckItem {
  text: string;
  syl: number | '?';
  note: string;
}
export interface LinesResult {
  rows: { name: string; items: LineCheckItem[] }[];
}
export interface ChordIdea {
  chords: string[];
  feel: string;
}
export interface ChordsResult {
  lineId: string;
  key: string;
  ideas: ChordIdea[];
}
export interface ToolResults {
  feedback: FeedbackResult;
  rhymes: RhymesResult;
  lines: LinesResult;
  chords: ChordsResult;
}

/** What the answer needs to know about the request it answers. */
export type ToolContext = { word: string } | { sections: SectionLines[] } | { lineId: string } | Record<string, never>;

export interface ToolInput {
  /** Rhymes. */
  word?: string;
  /** Chord ideas: the line they are for. */
  lineId?: string;
}

export type ToolRequest = Pick<ChatRequest, 'system' | 'messages' | 'tier' | 'maxTokens'> & { context: ToolContext };

const songBlock = (song: Song) => `Song (ChordPro, chords in [brackets]):\n<<<\n${toChordPro(song)}\n>>>\n\n`;

/** Why a tool cannot start yet, in the prototype's words, or null. */
export function toolBlocker(tool: ToolName, song: Song, input: ToolInput): string | null {
  if (tool === 'rhymes') return (input.word ?? '').trim() ? null : TOOL_COPY.needWord;
  if (!lineChoices(song).length) return TOOL_COPY.needLines;
  if (tool === 'chords' && !lineChoices(song).some((c) => c.lineId === input.lineId)) return TOOL_COPY.needLine;
  return null;
}

/** Prototype `buildPrompt`. The caller checks `toolBlocker` first. */
export function buildToolRequest(tool: ToolName, song: Song, input: ToolInput): ToolRequest {
  const base = { system: PRE, tier: TOOL_TIER[tool], maxTokens: TOOL_MAX_TOKENS[TOOL_TIER[tool]] };
  const user = (content: string, context: ToolContext) => ({ ...base, messages: [{ role: 'user' as const, content }], context });
  if (tool === 'feedback') {
    return user(
      songBlock(song) +
        'Give feedback on this song as JSON: {"strengths":["2 or 3 items, each quoting a few of her own words and saying why they work"],"questions":["2 questions that help her decide where to take the song next"],"tip":"one small craft tip about structure, rhythm, rhyme or imagery, explained without writing any lyrics"}. Each item under 30 words.',
      {},
    );
  }
  if (tool === 'rhymes') {
    const word = (input.word ?? '').trim().toLowerCase();
    return user(
      'Act as a rhyming dictionary for the word "' +
        cut(word, 40) +
        '". JSON: {"perfect":["up to 12 true rhymes"],"near":["up to 10 slant or near rhymes"],"related":["up to 8 words with the same feeling or imagery"]}. Single words or two-word phrases a songwriter would actually sing. Nothing offensive.',
      { word },
    );
  }
  if (tool === 'lines') {
    const sections = uniqueSections(song);
    return user(
      'Count the sung syllables in each lyric line below and compare the rhythm with nearby lines and with matching lines in other sections.\n\n' +
        sections.map((s, i) => `Section ${i + 1}: ${s.name}\n${s.lines.map((l, j) => `${j + 1}. ${l}`).join('\n')}`).join('\n\n') +
        '\n\nJSON: {"sections":[{"lines":[{"syllables":8,"note":""}]}]} with exactly one entry per section and one per line, in the same order. "note" is empty when the line flows fine; otherwise under 15 words naming the rhythm bump (for example, three more syllables than the line it pairs with), without rewriting the line. Flag only real bumps.',
      { sections },
    );
  }
  const choice = lineChoices(song).find((c) => c.lineId === input.lineId) ?? (lineChoices(song)[0] as LineChoice);
  return user(
    songBlock(song) +
      `Suggest chords for this line from the "${choice.name}" section: "${choice.text}". JSON: {"key":"your best guess at the key, like G major","ideas":[{"chords":["C","G","D"],"feel":"under 12 words on how it sounds"}]}. Give 3 ideas of 2 to 4 standard chord symbols each, fitting the key and the chords she already uses, ranging from safe to a little surprising.`,
    { lineId: choice.lineId },
  );
}

// ---------- checking the answer ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Cut to `len` characters without splitting an emoji. */
const cut = (s: string, len: number) => Array.from(s).slice(0, len).join('');

/** Prototype `arr`: a list of trimmed, non-empty strings, at most `n` of them, each cut to `len`. */
const strings = (x: unknown, n: number, len: number): string[] =>
  Array.isArray(x) ? x.map((s) => String(s == null ? '' : s).trim()).filter(Boolean).slice(0, n).map((s) => cut(s, len)) : [];
const text = (x: unknown, len: number) => cut(String(x || ''), len);

/** The prototype's chord check. The domain has no chord parser, so the app keeps this one pattern. */
const CHORD_NAME = /^[A-G][#b]?[A-Za-z0-9#b/+()]{0,8}$/;
export const isChordName = (c: string) => CHORD_NAME.test(c);

export type ToolOutcome<T extends ToolName = ToolName> = { ok: true; result: ToolResults[T] } | { ok: false; code: 'bad_output' };

function clean(tool: ToolName, v: Obj, context: ToolContext): ToolResults[ToolName] {
  if (tool === 'feedback') return { strengths: strings(v.strengths, 3, 240), questions: strings(v.questions, 2, 200), tip: text(v.tip, 260) };
  if (tool === 'rhymes') return { word: (context as { word: string }).word, perfect: strings(v.perfect, 12, 30), near: strings(v.near, 10, 30), related: strings(v.related, 8, 30) };
  if (tool === 'lines') {
    const got = Array.isArray(v.sections) ? v.sections : [];
    const sections = (context as { sections: SectionLines[] }).sections;
    return {
      rows: sections.map((s, i) => ({
        name: s.name,
        items: s.lines.map((line, j): LineCheckItem => {
          const sec = got[i];
          const r = (isObj(sec) && Array.isArray(sec.lines) && sec.lines[j]) || {};
          const row = isObj(r) ? r : {};
          const n = Math.round(+(row.syllables as number));
          return { text: line, syl: Number.isFinite(n) && n > 0 && n < 60 ? n : '?', note: text(row.note, 140) };
        }),
      })),
    };
  }
  const ideas = (Array.isArray(v.ideas) ? v.ideas : []).slice(0, 3).map((i): ChordIdea => {
    const o = isObj(i) ? i : {};
    return { chords: strings(o.chords, 4, 10).filter(isChordName), feel: text(o.feel, 100) };
  });
  return { lineId: (context as { lineId: string }).lineId, key: text(v.key, 40), ideas: ideas.filter((i) => i.chords.length) };
}

/** Prototype `cleanRes`, with the first-{...} extraction from `runTool`. Never throws. */
export function cleanToolResult<T extends ToolName>(tool: T, reply: string, context: ToolContext): ToolOutcome<T> {
  try {
    const m = String(reply ?? '').match(/\{[\s\S]*\}/);
    if (!m) return { ok: false, code: 'bad_output' };
    const parsed: unknown = JSON.parse(m[0]);
    if (!isObj(parsed)) return { ok: false, code: 'bad_output' };
    return { ok: true, result: clean(tool, parsed, context) as ToolResults[T] };
  } catch {
    return { ok: false, code: 'bad_output' };
  }
}

/** Prototype `ideasRow`: each idea's chords once, in order. */
export function chordIdeaSymbols(result: ChordsResult): string[] {
  const out: string[] = [];
  for (const idea of result.ideas) for (const c of idea.chords) if (!out.includes(c)) out.push(c);
  return out;
}

// ---------- rhymes cache ----------

export interface RhymeCache {
  get(word: string): RhymesResult | undefined;
  set(word: string, result: RhymesResult): void;
}

/** Prototype `rcache`: one answer per word, in memory for the app session, never written to disk. */
export function createRhymeCache(): RhymeCache {
  const words = new Map<string, RhymesResult>();
  const key = (w: string) => w.trim().toLowerCase();
  return { get: (w) => words.get(key(w)), set: (w, r) => void words.set(key(w), r) };
}
export const rhymeCache = createRhymeCache();

// ---------- running a tool ----------

export type RunResult<T extends ToolName = ToolName> = { ok: true; result: ToolResults[T] } | { ok: false; message: string };

/** Prototype `runTool`: check, ask, check the answer. Never throws; errors are the helper's copy. */
export async function runTool<T extends ToolName>(
  tool: T,
  song: Song,
  input: ToolInput,
  deps: { provider: ChatProvider; cache?: RhymeCache; signal?: AbortSignal },
): Promise<RunResult<T>> {
  const blocked = toolBlocker(tool, song, input);
  if (blocked) return { ok: false, message: blocked };
  const cache = deps.cache ?? rhymeCache;
  if (tool === 'rhymes') {
    const hit = cache.get(input.word ?? '');
    if (hit) return { ok: true, result: hit as ToolResults[T] };
  }
  const { context, ...request } = buildToolRequest(tool, song, input);
  const reply = await deps.provider.send({ ...request, signal: deps.signal });
  if (!reply.ok) return { ok: false, message: ERROR_COPY[reply.code] };
  const cleaned = cleanToolResult(tool, reply.text, context);
  if (!cleaned.ok) return { ok: false, message: ERROR_COPY.failed };
  if (tool === 'rhymes') cache.set((context as { word: string }).word, cleaned.result as RhymesResult);
  return cleaned;
}
