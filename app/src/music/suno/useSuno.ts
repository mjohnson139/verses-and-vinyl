import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { SUNO_MODEL } from '../../helper/settings';
import { demoStore } from '../deviceDemos';
import { musicState } from '../useMusic';
import type { DemoInfo } from '../demoStore';
import { onAppLink, openWeb, sunoAuth, sunoClient, sunoFetch } from './deviceSuno';
import type { ConnectResult } from './sunoAuth';
import { SunoError } from './sunoClient';
import { askDownload, fetchFile, waitForTakes } from './sunoSongs';
import type { SunoClip } from './sunoSongs';

export const CONNECT_MESSAGES: Record<Exclude<ConnectResult, 'ignored'>, string> = {
  connected: 'Connected to Suno.',
  denied: 'You did not allow the connection. Nothing changed.',
  expired: 'The sign-in took too long. Tap Connect Suno again.',
  offline: 'The app could not reach Suno. Tap Connect Suno again when you are online.',
  failed: 'Suno did not accept the sign-in. Tap Connect Suno again.',
};

let note: string | null = null;
const noteListeners = new Set<() => void>();
export function setConnectNote(text: string | null): void {
  note = text;
  noteListeners.forEach((l) => l());
}
const subscribeNote = (l: () => void) => {
  noteListeners.add(l);
  return () => void noteListeners.delete(l);
};

export const useConnectNote = (): string | null => useSyncExternalStore(subscribeNote, () => note);
export const useSunoConnected = (): boolean => useSyncExternalStore(sunoAuth.subscribe, sunoAuth.isConnected);

/** Opens Suno's sign-in in the browser. The answer comes back through `useSunoReturn`. */
export async function connectSuno(): Promise<void> {
  setConnectNote('Opening Suno…');
  try {
    await openWeb(await sunoAuth.start());
    setConnectNote('Sign in to Suno in the browser, then come back here.');
  } catch {
    setConnectNote('The app could not open the Suno sign-in. Try again when you are online.');
  }
}

/**
 * In the app's root: takes the answer of Suno's sign-in, also when the sign-in started the app again. Once connected,
 * Suno is the picked model, and `onConnected` shows the next step. Give a function that stays the same.
 */
export function useSunoReturn(onConnected: () => void): void {
  useEffect(
    () =>
      onAppLink((url) => {
        void sunoAuth
          .finish(url)
          .catch((): ConnectResult => 'failed')
          .then((result) => {
            if (result === 'ignored') return;
            setConnectNote(CONNECT_MESSAGES[result]);
            if (result === 'connected') {
              musicState.setModel(SUNO_MODEL);
              onConnected();
            }
            AccessibilityInfo.announceForAccessibility(CONNECT_MESSAGES[result]);
          });
      }),
    [onConnected],
  );
}

/** The time between two questions: 5 seconds at first, then longer, 1 minute at most. */
const GAP_MS = 5000;
const LONG_GAP_MS = 60_000;
/** A new song can be unknown at Suno for a moment. After this time it is deleted there. */
const GONE_MS = 10 * 60_000;
const unsettled = (d: DemoInfo) => d.suno?.status === 'making' || d.suno?.status === 'playable';

/** When Suno first did not know a take. */
const missing = new Map<string, number>();

/** Asks for all takes at once. If Suno does not know one of them, asks for each, so one cannot stop the others. */
async function askAbout(open: readonly DemoInfo[], until: 'playable' | 'complete'): Promise<SunoClip[]> {
  const gone = (e: unknown) => e instanceof SunoError && e.code === 'not_found';
  try {
    return await waitForTakes(sunoClient, open.map((d) => d.suno!.clipId), until);
  } catch (e) {
    if (!gone(e)) throw e;
  }
  const out: SunoClip[] = [];
  for (const d of open) {
    const clipId = d.suno!.clipId;
    try {
      out.push(...(await waitForTakes(sunoClient, [clipId], 'playable')));
      missing.delete(clipId);
    } catch (e) {
      if (!gone(e)) throw e;
      if (!missing.has(clipId)) missing.set(clipId, Date.now());
      if (Date.now() - missing.get(clipId)! > GONE_MS) out.push({ clipId, status: 'failed', error: 'It is not in your Suno library.' });
    }
  }
  return out;
}

/**
 * While a screen shows takes that Suno still makes, asks Suno how they are and updates their records. Asking is
 * free. It stops when the screen closes, and starts again when one opens.
 */
export function useWatchTakes(demos: readonly DemoInfo[]): void {
  const connected = useSunoConnected();
  // At most 12 takes in one question (Suno's limit).
  const open = demos.filter(unsettled).slice(0, 12);
  const key = open.map((d) => `${d.songId}/${d.id}/${d.suno!.status}`).join(' ');
  useEffect(() => {
    if (!key || !connected) return;
    let on = true;
    const until = open.some((d) => d.suno!.status === 'making') ? 'playable' : 'complete';
    void (async () => {
      for (let n = 0; on; n++) {
        const started = Date.now();
        try {
          const clips = await askAbout(open, until);
          if (!on) return;
          for (const d of open) {
            const c = clips.find((x) => x.clipId === d.suno!.clipId);
            if (c) demoStore.updateTake(d.songId, d.id, { status: c.status, ...(c.url ? { url: c.url } : {}), ...(c.duration ? { duration: c.duration } : {}), ...(c.error ? { error: c.error } : {}) });
          }
        } catch (e) {
          // Signed out: nothing more to ask. Anything else may pass, so ask again.
          if (e instanceof SunoError && e.code === 'signed_out') return;
        }
        await new Promise((r) => setTimeout(r, Math.max(0, Math.min(LONG_GAP_MS, GAP_MS * (1 + n / 4)) - (Date.now() - started))));
      }
    })();
    return () => {
      on = false;
    };
    // `key` names every take in `open` and its status.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, connected]);
}

/**
 * Puts a take on this device. With `confirm` false it never spends a download: 'ask' means that Suno would use one.
 * 'later' means that Suno still prepares the file.
 */
export async function keepOnDevice(demo: DemoInfo, confirm: boolean): Promise<'kept' | 'ask' | 'later' | 'gone'> {
  for (let n = 0; n < 3; n++) {
    const answer = await askDownload(sunoClient, demo.suno!.clipId, confirm);
    if (answer.kind === 'ask') return 'ask';
    if (answer.kind === 'url') {
      const file = await fetchFile((url) => sunoFetch(url, { method: 'GET', headers: {} }), answer.url);
      return demoStore.keepTake(demo.songId, demo.id, file.bytes, file) ? 'kept' : 'gone';
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return 'later';
}
