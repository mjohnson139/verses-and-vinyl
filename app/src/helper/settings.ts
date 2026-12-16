import type { Fs } from '../store/fs';

/** Providers the helper can use (epic #162). Anthropic is the default. */
export type Provider = 'anthropic' | 'openrouter';
export const PROVIDERS: readonly Provider[] = ['anthropic', 'openrouter'];

export interface Settings {
  version: 1;
  /** `model`: the OpenRouter model id the songwriter picked, or null. Anthropic uses its own fixed models. */
  helper: { enabled: boolean; provider: Provider; model: string | null };
}

export const SETTINGS_FILE = 'settings.json';

export const defaultSettings = (): Settings => ({ version: 1, helper: { enabled: false, provider: 'anthropic', model: null } });

/** Reads settings from file text. Anything unknown or damaged gives the defaults (helper off). Never throws. */
export function parseSettings(text: string | null): Settings {
  const defaults = defaultSettings();
  if (text === null) return defaults;
  try {
    const raw: unknown = JSON.parse(text);
    const helper = (raw as { helper?: { enabled?: unknown; provider?: unknown; model?: unknown } } | null)?.helper;
    if ((raw as { version?: unknown } | null)?.version !== 1) return defaults;
    const provider = PROVIDERS.includes(helper?.provider as Provider) ? (helper!.provider as Provider) : 'anthropic';
    // A model id is "company/name". Anything else is dropped, so a damaged file cannot send a strange model id.
    const model = typeof helper?.model === 'string' && /^[\w.-]+\/[\w.:-]+$/.test(helper.model) && helper.model.length <= 200 ? helper.model : null;
    return { ...defaults, helper: { enabled: helper?.enabled === true, provider, model } };
  } catch {
    return defaults;
  }
}

export const serializeSettings = (settings: Settings): string => JSON.stringify(settings);

/** The settings file is not a song: it lives beside `songs/`, so no backup, export or list reads it. */
export function readSettings(fs: Fs, root: string): Settings {
  try {
    return parseSettings(fs.readText(`${root}/${SETTINGS_FILE}`));
  } catch {
    return defaultSettings();
  }
}

/** Temp file first, then a move over the old one, so a kill never leaves half a file in place. */
export function writeSettings(fs: Fs, root: string, settings: Settings): void {
  const path = `${root}/${SETTINGS_FILE}`;
  fs.mkdirp(root);
  fs.writeText(`${path}.tmp`, serializeSettings(settings));
  fs.move(`${path}.tmp`, path);
}
