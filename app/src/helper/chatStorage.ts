import type { Fs } from '../store/fs';
import type { ChatTurn } from './songChatRequest';
import { MAX_TURNS } from './songChatRequest';

/**
 * Chats live on the device only: `helper-chats/<songId>.json` beside
 * settings.json, outside `songs/`, so no backup, export or song list reads
 * them (decision, #63).
 */
export const CHATS_DIR = 'helper-chats';
const chatPath = (root: string, songId: string) => `${root}/${CHATS_DIR}/${songId}.json`;

function parseTurns(text: string | null): ChatTurn[] {
  if (text === null) return [];
  try {
    const raw: unknown = JSON.parse(text);
    const turns = (raw as { turns?: unknown } | null)?.turns;
    if (!Array.isArray(turns)) return [];
    return turns
      .filter((t): t is ChatTurn => (t?.role === 'user' || t?.role === 'assistant') && typeof t.text === 'string')
      .slice(-MAX_TURNS)
      .reduce<ChatTurn[]>((kept, t) => (kept.length === 0 && t.role === 'assistant' ? kept : [...kept, t]), []);
  } catch {
    return [];
  }
}

/** A missing or damaged file is an empty chat. Never throws. */
export function readChat(fs: Fs, root: string, songId: string): ChatTurn[] {
  try {
    return parseTurns(fs.readText(chatPath(root, songId)));
  } catch {
    return [];
  }
}

/** Temp file first, then a move, as for settings. Never throws: a chat that cannot be saved is lost, not fatal. */
export function writeChat(fs: Fs, root: string, songId: string, turns: ChatTurn[]): void {
  try {
    const path = chatPath(root, songId);
    fs.mkdirp(`${root}/${CHATS_DIR}`);
    fs.writeText(`${path}.tmp`, JSON.stringify({ version: 1, turns: turns.slice(-MAX_TURNS) }));
    fs.move(`${path}.tmp`, path);
  } catch {
    // Keep the chat in memory only.
  }
}

/** Call when a song is deleted. */
export function removeChat(fs: Fs, root: string, songId: string): void {
  try {
    fs.remove(chatPath(root, songId));
    fs.remove(`${chatPath(root, songId)}.tmp`);
  } catch {
    // Nothing to remove.
  }
}
