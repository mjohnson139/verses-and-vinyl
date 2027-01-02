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
 * releases the player when the card unmounts, so playback stops when the songwriter leaves the song. Reads the
 * local demo file. Only a Suno take that is not kept here goes over the network, to Suno (#242).
 */
export function useDemoPlayer(): DemoPlayerControls {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A take from Suno needs longer to start than a local file, and it has its own message.
  const [streaming, setStreaming] = useState(false);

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
      setError(streaming ? 'Could not play this take from Suno. Tap Open in Suno to hear it there.' : 'Could not play the demo. The file may be damaged. Delete it and make a new one.');
    }, streaming ? 20_000 : 5000);
    return () => clearTimeout(t);
  }, [current, status.isLoaded, player, streaming]);

  // At the end, go back to the start, so the next Play plays it again.
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      void player.seekTo(0).catch(() => undefined);
    }
  }, [status.didJustFinish, player]);

  /** Pause or play the demo that is loaded. False when another one is. */
  const resume = (id: string): boolean => {
    if (current !== id) return false;
    if (status.playing) {
      player.pause();
      return true;
    }
    if (status.duration > 0 && status.currentTime >= status.duration - 0.25) void player.seekTo(0).catch(() => undefined);
    player.play();
    return true;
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
        if (resume(id)) return;
        if (!new File(uri).exists) {
          setError('This demo file is missing. Delete it and make a new one.');
          return;
        }
        audioMode();
        setStreaming(false);
        player.replace({ uri });
        setCurrent(id);
        player.play();
      } catch {
        setError('Could not play the demo.');
      }
    },
    toggleStream(id, source) {
      try {
        setError(null);
        if (resume(id)) return;
        audioMode();
        setStreaming(true);
        player.replace(source);
        setCurrent(id);
        player.play();
      } catch {
        setError('Could not play this take from Suno.');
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
