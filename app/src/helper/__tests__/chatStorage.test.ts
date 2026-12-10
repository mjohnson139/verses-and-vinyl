import { createSong } from '@verses-and-vinyl/domain';
import { describe, expect, it } from 'vitest';
import { createStore } from '../../store/core';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { CHATS_DIR, readChat, removeChat, writeChat } from '../chatStorage';
import type { ChatTurn } from '../songChatRequest';

const ROOT = '/data';
const turns: ChatTurn[] = [
  { role: 'user', text: 'a verse' },
  { role: 'assistant', text: 'Done.' },
];

describe('chat storage', () => {
  it('round-trips and leaves no temp file', () => {
    const { fs, files } = createFakeFs();
    writeChat(fs, ROOT, 's1', turns);
    expect(readChat(fs, ROOT, 's1')).toEqual(turns);
    expect([...files.keys()]).toEqual([`${ROOT}/${CHATS_DIR}/s1.json`]);
  });

  it('drops leading assistant turns when reading', () => {
    const { fs } = createFakeFs();
    writeChat(fs, ROOT, 's1', [{ role: 'assistant', text: 'orphan' }, ...turns]);
    expect(readChat(fs, ROOT, 's1')).toEqual(turns);
  });

  it('reads a missing or damaged file as an empty chat', () => {
    const { fs } = createFakeFs();
    expect(readChat(fs, ROOT, 's1')).toEqual([]);
    fs.mkdirp(`${ROOT}/${CHATS_DIR}`);
    for (const text of ['{"turns":[{"role":"us', 'null', '{"turns":5}', '[]']) {
      fs.writeText(`${ROOT}/${CHATS_DIR}/s1.json`, text);
      expect(readChat(fs, ROOT, 's1')).toEqual([]);
    }
  });

  it('removes the chat file', () => {
    const { fs, files } = createFakeFs();
    writeChat(fs, ROOT, 's1', turns);
    removeChat(fs, ROOT, 's1');
    expect(files.size).toBe(0);
    expect(() => removeChat(fs, ROOT, 's1')).not.toThrow();
  });

  it('is not a song: not listed, not exported', async () => {
    const { fs } = createFakeFs();
    const store = createStore(fs, ROOT, { now: () => 1 });
    await store.saveSong({ ...createSong(100, () => 's1'), id: 's1' });
    writeChat(fs, ROOT, 's1', turns);
    expect((await store.listSongs()).map((e) => e.id)).toEqual(['s1']);
    expect((await store.rescan()).map((e) => e.id)).toEqual(['s1']);
    const exported = await store.exportSongs();
    expect(exported.map((e) => e.id)).toEqual(['s1']);
    expect(exported.some((e) => e.text.includes('a verse'))).toBe(false);
    expect(readChat(fs, ROOT, 's1')).toEqual(turns);
  });
});
