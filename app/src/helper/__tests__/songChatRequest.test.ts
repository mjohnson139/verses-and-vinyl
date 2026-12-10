import { createSong, songHelper } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { buildChatRequest, MAX_TURNS, SYSTEM_PROMPT, type ChatTurn } from '../songChatRequest';

const song = { ...createSong(1, () => 'x'), title: 'Home' };

describe('buildChatRequest', () => {
  it('puts the persona and the rules in the system text', () => {
    expect(SYSTEM_PROMPT).toContain('young songwriters');
    expect(SYSTEM_PROMPT).toContain('Never name real artists');
    expect(SYSTEM_PROMPT).toContain('ChordPro');
    expect(SYSTEM_PROMPT).toContain('"ref" such as "n1"');
    expect(SYSTEM_PROMPT).toContain('If the song is empty, write a full first draft from their idea: verses, a chorus, chords on the lines, and an arrangement.');
  });

  it('ends with the request and the current song JSON', () => {
    const { system, messages } = buildChatRequest(song, [], 'a verse about home');
    expect(system).toBe(SYSTEM_PROMPT);
    expect(messages).toHaveLength(1);
    const last = messages[0]!;
    expect(last.role).toBe('user');
    expect(last.content).toContain('a verse about home');
    expect(last.content).toContain(JSON.stringify(songHelper.songForModel(song)));
  });

  it('sends earlier turns as plain text, only the last 6', () => {
    const turns: ChatTurn[] = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `t${i}` }));
    const { messages } = buildChatRequest(song, turns, 'more');
    expect(messages).toHaveLength(MAX_TURNS + 1);
    expect(messages.slice(0, -1).map((m) => m.content)).toEqual(['t4', 't5', 't6', 't7', 't8', 't9']);
    expect(messages[0]!.content).not.toContain('sections');
  });

  it('never starts with an assistant turn, even when the window cuts an exchange in half', () => {
    const roles = ['user', 'assistant', 'assistant', 'user', 'assistant', 'user', 'assistant'] as const;
    const turns: ChatTurn[] = roles.map((role, i) => ({ role, text: `t${i}` }));
    // The last 6 turns start at t1 (assistant): the two leading assistant turns go.
    const earlier = buildChatRequest(song, turns, 'go').messages.slice(0, -1);
    expect(earlier.map((m) => m.content)).toEqual(['t3', 't4', 't5', 't6']);
    expect(earlier[0]!.role).toBe('user');
    expect(buildChatRequest(song, [{ role: 'assistant', text: 'only' }], 'go').messages).toHaveLength(1);
  });
});
