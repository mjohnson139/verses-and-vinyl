/**
 * Over-the-air updates while the app runs (preview builds only; production
 * has updates off, docs/decisions.md 2026-12-01). expo-updates already checks
 * on a cold start; this also checks whenever the app comes back to the
 * foreground and downloads in the background. A ready update is offered on My
 * Songs (a toast: Update, or dismiss); it never interrupts writing. Dismissed,
 * it isn't offered again this session, and expo-updates runs it on the next
 * cold start anyway. A long-press on the footer line checks at once and offers
 * it again.
 *
 * Pure: the expo-updates calls come in as a port, so the rules are tested in
 * node (`__tests__/updater.test.ts`); `updatesPort.ts` is the real port.
 */

export interface UpdatesPort {
  /** False in production, development and web: then nothing here does anything. */
  enabled: boolean;
  /** Whether the server has an update this build can run. */
  check(): Promise<boolean>;
  /** Downloads it; true when a new update is now ready to run. */
  fetch(): Promise<boolean>;
  /** Restarts the JS on the downloaded update. */
  reload(): Promise<void>;
}

export type CheckResult = 'off' | 'busy' | 'none' | 'ready' | 'error';

export interface Updater {
  /** The app came to the foreground. Skipped within `minIntervalMs` of the last check. */
  onForeground(): Promise<CheckResult>;
  /** Check now, ignoring the interval (the hidden long-press). */
  checkNow(): Promise<CheckResult>;
  /** Whether to offer the update now: downloaded, not dismissed, not already being applied. */
  shouldOffer(): boolean;
  /** The songwriter dismissed the offer: don't offer it again until they ask (`checkNow`). */
  dismiss(): void;
  /** The songwriter chose Update: reload if downloaded. `beforeReload` saves first and may refuse by throwing. */
  applyIfReady(beforeReload: () => Promise<void>): Promise<boolean>;
}

export function createUpdater(port: UpdatesPort, now: () => number, minIntervalMs = 30_000): Updater {
  let ready = false;
  let running: Promise<CheckResult> | null = null;
  let lastCheck = -Infinity;
  let applying = false;
  let dismissed = false;

  const run = (): Promise<CheckResult> => {
    if (!port.enabled) return Promise.resolve('off');
    if (ready) return Promise.resolve('ready');
    if (running) return running;
    lastCheck = now();
    running = (async (): Promise<CheckResult> => {
      try {
        if (!(await port.check())) return 'none';
        ready = await port.fetch();
        return ready ? 'ready' : 'none';
      } catch {
        return 'error';
      } finally {
        running = null;
      }
    })();
    return running;
  };

  return {
    onForeground() {
      if (port.enabled && !ready && !running && now() - lastCheck < minIntervalMs) return Promise.resolve('busy');
      return run();
    },
    checkNow() {
      dismissed = false;
      return run();
    },
    shouldOffer: () => ready && !dismissed && !applying,
    dismiss() {
      dismissed = true;
    },
    async applyIfReady(beforeReload) {
      if (!ready || applying) return false;
      applying = true;
      try {
        await beforeReload();
        await port.reload();
        return true;
      } catch {
        applying = false;
        return false;
      }
    },
  };
}

/** What the footer line says for a moment after a long-press. */
export function checkMessage(result: CheckResult): string {
  switch (result) {
    case 'off':
      return 'Updates are off in this build';
    case 'busy':
      return 'Checking for an update…';
    case 'none':
      return 'Up to date';
    case 'ready':
      return 'A new version is ready';
    case 'error':
      return "Couldn't check for an update";
  }
}
