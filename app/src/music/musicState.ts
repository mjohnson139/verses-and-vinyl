import type { Fs } from '../store/fs';
import type { KeyStore } from '../helper/keyStore';
import { MUSIC_MODELS, readSettings, writeSettings } from '../helper/settings';
import type { Settings } from '../helper/settings';

export interface MusicSnapshot {
  enabled: boolean;
  model: string;
  /** True when an OpenRouter key is saved. The key itself is never held here. */
  hasKey: boolean;
  /** True when the songwriter is connected to Suno (#242). */
  suno: boolean;
}

export interface MusicState {
  getSnapshot(): MusicSnapshot;
  subscribe(listener: () => void): () => void;
  /** False if the file cannot be written (the switch still holds in memory). */
  setEnabled(enabled: boolean): boolean;
  setModel(model: string): boolean;
  /** Reads the key store again, after the songwriter saves or removes the OpenRouter key. */
  refreshKey(): Promise<void>;
  /** Says if the songwriter is connected to Suno. */
  setSuno(connected: boolean): void;
  /** The OpenRouter key, for the demo request only. */
  getKey(): Promise<string | null>;
}

/** The one rule for every song-demo entry point (#183 R1): the switch is on, and an OpenRouter key is saved or Suno is connected. */
export const musicEnabled = (s: MusicSnapshot): boolean => s.enabled && (s.hasKey || s.suno);

/** Song-demo settings (the `music` part of settings.json) and whether an OpenRouter key is saved. */
export function createMusicState(deps: { fs: Fs; root: string; keys: Pick<KeyStore, 'get'> }): MusicState {
  const { fs, root, keys } = deps;
  let settings: Settings['music'] = { ...readSettings(fs, root).music };
  let hasKey = false;
  let suno = false;
  let snapshot: MusicSnapshot = { ...settings, hasKey, suno };
  const listeners = new Set<() => void>();
  const changed = () => {
    snapshot = { ...settings, hasKey, suno };
    listeners.forEach((l) => l());
  };
  const write = (next: Settings['music']) => {
    settings = next;
    let ok = true;
    try {
      writeSettings(fs, root, { ...readSettings(fs, root), music: next });
    } catch {
      ok = false;
    }
    changed();
    return ok;
  };
  const refreshKey = async () => {
    try {
      const has = !!(await keys.get('openrouter'));
      if (has !== hasKey) {
        hasKey = has;
        changed();
      }
    } catch {
      // Keep what we had.
    }
  };
  void refreshKey();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setEnabled: (enabled) => write({ ...settings, enabled }),
    setModel: (model) => ((MUSIC_MODELS as readonly string[]).includes(model) ? write({ ...settings, model }) : false),
    refreshKey,
    setSuno(connected) {
      if (connected === suno) return;
      suno = connected;
      changed();
    },
    getKey: () => keys.get('openrouter'),
  };
}
