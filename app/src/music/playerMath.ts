/** Pure helpers for the demo player (#176): time text and seek math. No React, no native code. */

/** What a demo player shows and does. The native player (expo-audio) and the web test player both give this. */
export interface DemoPlayback {
  /** The id of the demo that is loaded, or null. */
  current: string | null;
  playing: boolean;
  /** Seconds. */
  time: number;
  /** Seconds; 0 until the file is loaded. */
  duration: number;
  /** A message when the demo could not be played, or null. */
  error: string | null;
}

export interface DemoPlayerControls {
  playback: DemoPlayback;
  /** Play the demo at `uri` (loading it first if another one is loaded), or pause it if it is playing. */
  toggle(id: string, uri: string): void;
  /** Like `toggle`, for a take that plays from Suno, with the sign-in Suno needs (#242). */
  toggleStream(id: string, source: { uri: string; headers: Record<string, string> }): void;
  /** Seek the loaded demo to `seconds`. */
  seek(seconds: number): void;
  /** Stop and unload. */
  stop(): void;
}

export const IDLE: DemoPlayback = { current: null, playing: false, time: 0, duration: 0, error: null };

/** "m:ss" for seconds (or "h:mm:ss" past an hour). Bad input gives "0:00". */
export function clockText(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** How far through the demo, 0 to 1. */
export function progress(time: number, duration: number): number {
  return duration > 0 ? clamp01(time / duration) : 0;
}

/** The time for a tap at `x` on a bar `width` wide. */
export function seekAt(x: number, width: number, duration: number): number {
  if (!(width > 0) || !(duration > 0)) return 0;
  return clamp01(x / width) * duration;
}

/** A step forward or back (accessibility increment and decrement), kept inside the demo. */
export function stepSeek(time: number, delta: number, duration: number): number {
  if (!(duration > 0)) return 0;
  return Math.min(duration, Math.max(0, (Number.isFinite(time) ? time : 0) + delta));
}
