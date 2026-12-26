import { setAudioModeAsync } from 'expo-audio';

/** `alone`: other apps' audio stops (a demo). `mix`: it plays on, so notes can be found against it (#256). */
export type AudioUse = 'alone' | 'mix';

let current: AudioUse | null = null;

/**
 * Sets the one audio session that every sound in the app shares. It plays with the silent switch on (the songwriter
 * asked to hear it), and never in the background. Returns null when the session is already set that way; otherwise a
 * promise that never rejects.
 */
export function audioMode(use: AudioUse): Promise<void> | null {
  if (current === use) return null;
  current = use;
  return setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: use === 'alone' ? 'doNotMix' : 'mixWithOthers' }).catch(() => {
    // Try again at the next sound.
    if (current === use) current = null;
  });
}
