import { scaleNotes } from '@verses-and-vinyl/domain';
import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { deviceFs } from '../store/deviceFs';
import { audioMode } from './audioMode';
import type { NotePlayer } from './notePlayerTypes';
import { noteWav, scaleWav } from './noteSound';

/** Change this when the sound changes, so old files are not used. */
const SOUND_VERSION = 'v1';

/** The sound's file in the cache, made the first time it is needed. The system may delete it; then it is made again. */
function soundFile(name: string, make: () => Uint8Array): string {
  const dir = new Directory(Paths.cache, 'notes', SOUND_VERSION);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, `${name}.wav`);
  if (!file.exists) {
    // Written beside it and moved, so a kill never leaves half a sound that would be used from then on.
    const part = new File(dir, `${name}.part`);
    if (!part.exists) part.create();
    part.writeSync(make());
    deviceFs.move(part.uri, file.uri);
  }
  return file.uri;
}

/**
 * Plays notes and scales (#256) on `expo-audio`. Each note on the pad has a player of its own, loaded before the tap,
 * so it sounds at once and rings on under the next one. A sound that fails is skipped: it must never break an edit.
 */
export function createNotePlayer(): NotePlayer {
  const notes = new Map<number, AudioPlayer>();
  let scale: AudioPlayer | null = null;
  let loading: ReturnType<typeof setTimeout> | undefined;
  // Keep the session on between notes: turning it on again is slow enough to hear.
  const make = (uri: string | null) => createAudioPlayer(uri ? { uri } : null, { keepAudioSessionActive: true });

  // `remove` alone only drops the player from the module's list: it sounds on until the JS object is collected.
  const free = (player: AudioPlayer) => {
    try {
      player.pause();
      player.remove();
      player.release();
    } catch {
      // Already released.
    }
  };
  /** Runs `play` once the session lets other audio mix in; at once when it already does. */
  const whenMixed = (play: () => void) => {
    const ready = audioMode('mix');
    if (!ready) return play();
    void ready.then(() => {
      try {
        play();
      } catch {
        // Released while it waited.
      }
    });
  };

  const load = (midi: number): AudioPlayer => {
    const had = notes.get(midi);
    if (had) return had;
    const player = make(soundFile(`note-${midi}`, () => noteWav(midi)));
    // Back to the start as soon as it ends, so the next tap has nothing to wait for. Pause first: on Android a player
    // at its end still means to play, so a seek alone would start the note again, for ever.
    player.addListener('playbackStatusUpdate', (s) => {
      if (!s.didJustFinish) return;
      player.pause();
      player.seekTo(0, 0, 0).catch(() => undefined);
    });
    notes.set(midi, player);
    return player;
  };

  return {
    prepare(midis) {
      clearTimeout(loading);
      for (const [midi, player] of notes) {
        if (midis.includes(midi)) continue;
        notes.delete(midi);
        free(player);
      }
      const queue = [...midis];
      // One at a time, with a rest between them, so the first look at the Sound tab stays smooth.
      const next = () => {
        const midi = queue.shift();
        if (midi === undefined) return;
        try {
          load(midi);
        } catch {
          // The tap tries again.
        }
        loading = setTimeout(next, 16);
      };
      loading = setTimeout(next, 16);
    },
    note(midi) {
      try {
        const player = load(midi);
        whenMixed(() => {
          if (player.currentTime <= 0) return player.play();
          player
            .seekTo(0, 0, 0)
            .then(() => player.play())
            .catch(() => undefined);
        });
      } catch {
        // No sound this time.
      }
    },
    scale(key) {
      const notesOfKey = scaleNotes(key);
      if (!notesOfKey) return;
      try {
        const name = `scale-${notesOfKey[0]!.midi}-${key.endsWith('minor') ? 'minor' : 'major'}`;
        const uri = soundFile(name, () => scaleWav(key)!);
        scale ??= make(null);
        const player = scale;
        player.replace({ uri });
        whenMixed(() => player.play());
      } catch {
        // No sound this time.
      }
    },
    stopScale() {
      try {
        scale?.pause();
      } catch {
        // Nothing to stop.
      }
    },
    release() {
      clearTimeout(loading);
      for (const player of notes.values()) free(player);
      notes.clear();
      if (scale) free(scale);
      scale = null;
    },
  };
}
