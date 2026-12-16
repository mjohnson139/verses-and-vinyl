import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import type { DemoPlayerControls } from './playerMath';

let modeSet = false;
/** Play with the silent switch on (the songwriter asked to hear it); do not play on in the background. */
function audioMode(): void {
  if (modeSet) return;
  modeSet = true;
  setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'doNotMix' }).catch(() => {
    modeSet = false;
  });
}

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
  useEffect(() => audioMode(), []);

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
          player.play();
          return;
        }
        if (!new File(uri).exists) {
          setError('This demo file is missing. Delete it and make a new one.');
          return;
        }
        audioMode();
        player.replace({ uri });
        setCurrent(id);
        player.play();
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
