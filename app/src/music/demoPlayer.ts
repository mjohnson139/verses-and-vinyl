import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { audioMode } from './audioMode';
import type { DemoPlayerControls } from './playerMath';

/**
 * The in-app demo player (#176), on `expo-audio`. One player for the card, so one demo plays at a time. The hook
 * releases the player when the card unmounts, so playback stops when the songwriter leaves the song. Reads only
 * the local demo file; nothing goes over the network.
 */
export function useDemoPlayer(): DemoPlayerControls {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Set the audio session before the first Play, so the first tap is not silent with the silent switch on.
  useEffect(() => void audioMode('alone'), []);

  // A file that is there but does not load (a damaged MP3): say so, and unload it.
  useEffect(() => {
    if (current === null || status.isLoaded) return;
    const t = setTimeout(() => {
      if (player.isLoaded) return;
      try {
        player.pause();
        player.replace(null);
      } catch {
        // Already released.
      }
      setCurrent(null);
      setError('Could not play the demo. The file may be damaged. Delete it and make a new one.');
    }, 5000);
    return () => clearTimeout(t);
  }, [current, status.isLoaded, player]);

  // At the end, go back to the start, so the next Play plays it again.
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      void player.seekTo(0).catch(() => undefined);
    }
  }, [status.didJustFinish, player]);

  // The notes on the Sound tab may have let other audio mix in, so take the sound back first (audioMode.ts).
  const playAlone = () => {
    const ready = audioMode('alone');
    if (!ready) return player.play();
    void ready.then(() => {
      try {
        player.play();
      } catch {
        // Released while it waited: the songwriter left the song.
      }
    });
  };

  return {
    playback: {
      current,
      playing: current !== null && status.playing,
      time: current !== null && status.isLoaded ? status.currentTime : 0,
      duration: current !== null && status.isLoaded ? status.duration : 0,
      error,
    },
    toggle(id, uri) {
      try {
        setError(null);
        if (current === id) {
          if (status.playing) {
            player.pause();
            return;
          }
          if (status.duration > 0 && status.currentTime >= status.duration - 0.25) void player.seekTo(0).catch(() => undefined);
          playAlone();
          return;
        }
        if (!new File(uri).exists) {
          setError('This demo file is missing. Delete it and make a new one.');
          return;
        }
        player.replace({ uri });
        setCurrent(id);
        playAlone();
      } catch {
        setError('Could not play the demo.');
      }
    },
    seek(seconds) {
      if (current === null) return;
      void player.seekTo(seconds).catch(() => undefined);
    },
    stop() {
      try {
        player.pause();
        player.replace(null);
      } catch {
        // Already released.
      }
      setCurrent(null);
    },
  };
}
