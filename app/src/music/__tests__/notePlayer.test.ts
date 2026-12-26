import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A player that behaves as expo-audio's does on Android: at its end it still means to play, so a seek starts it again. */
class FakePlayer {
  currentTime = 0;
  wants = false;
  released = false;
  onStatus: (s: { didJustFinish: boolean }) => void = () => undefined;
  constructor(public uri: string | null) {}
  play() {
    if (this.released) throw new Error('released');
    this.wants = true;
    this.currentTime = 0.5;
    log.push(`play ${this.uri}`);
  }
  pause() {
    this.wants = false;
  }
  async seekTo(t: number) {
    this.currentTime = t;
  }
  replace(source: { uri: string }) {
    this.uri = source.uri;
    this.currentTime = 0;
  }
  addListener(_: string, fn: FakePlayer['onStatus']) {
    this.onStatus = fn;
  }
  remove() {}
  release() {
    this.released = true;
  }
}
let log: string[] = [];
let players: FakePlayer[] = [];
const files = new Map<string, Uint8Array | null>();

vi.mock('expo-audio', () => ({
  createAudioPlayer: (source: { uri: string } | null) => {
    const p = new FakePlayer(source?.uri ?? null);
    players.push(p);
    return p;
  },
  setAudioModeAsync: async (mode: { interruptionMode: string }) => void log.push(mode.interruptionMode),
}));
vi.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  Directory: class {
    exists = true;
  },
  File: class {
    uri: string;
    constructor(_dir: unknown, name: string) {
      this.uri = name;
    }
    get exists() {
      return files.has(this.uri);
    }
    create() {
      files.set(this.uri, null);
    }
    writeSync(bytes: Uint8Array) {
      files.set(this.uri, bytes);
    }
  },
}));
vi.mock('../../store/deviceFs', () => ({
  deviceFs: {
    move(from: string, to: string) {
      files.set(to, files.get(from)!);
      files.delete(from);
    },
  },
}));

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('createNotePlayer', () => {
  beforeEach(() => {
    log = [];
    players = [];
    files.clear();
    vi.resetModules();
  });
  const create = async () => (await import('../notePlayer')).createNotePlayer();

  it('plays only after other audio may mix in, and keeps the sound as one whole file', async () => {
    const notes = await create();
    notes.note(60);
    await settle();
    expect(log).toEqual(['mixWithOthers', 'play note-60.wav']);
    expect([...files.keys()]).toEqual(['note-60.wav']);
  });

  it('lets other audio mix in again after a demo took the sound', async () => {
    const notes = await create();
    const { audioMode } = await import('../audioMode');
    await audioMode('alone');
    notes.note(60);
    await settle();
    expect(log).toEqual(['doNotMix', 'mixWithOthers', 'play note-60.wav']);
  });

  it('a note that ends stays quiet, ready at its start', async () => {
    const notes = await create();
    notes.note(60);
    await settle();
    players[0]!.onStatus({ didJustFinish: true });
    await settle();
    expect([players[0]!.wants, players[0]!.currentTime]).toEqual([false, 0]);
  });

  it('a second tap plays the note again from its start, on the same player', async () => {
    const notes = await create();
    notes.note(60);
    await settle();
    notes.note(60);
    await settle();
    expect(players).toHaveLength(1);
    expect(log.filter((x) => x.startsWith('play'))).toHaveLength(2);
  });

  it('stops and frees the notes of the old octave, and everything on release', async () => {
    const notes = await create();
    notes.note(60);
    notes.scale('A minor');
    await settle();
    expect(log).toContain('play scale-57-minor.wav');
    notes.prepare([72]);
    expect([players[0]!.wants, players[0]!.released]).toEqual([false, true]);
    notes.release();
    expect(players.every((p) => p.released && !p.wants)).toBe(true);
  });

  it('a release while a note waits is not an error', async () => {
    const notes = await create();
    notes.note(60);
    notes.release();
    await settle();
    expect(log).toEqual(['mixWithOthers']);
  });
});
