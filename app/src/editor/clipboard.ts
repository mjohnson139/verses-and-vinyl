import * as Clipboard from 'expo-clipboard';

/**
 * Copy to the clipboard on iPhone, iPad and Android with `expo-clipboard`
 * (owner, 2026-12-06: a Copy button on every export tab; #98). It is a native
 * package, so it needs a new build; the `fingerprint` runtime version keeps
 * this code off the older builds. If the copy fails, Copy opens the share sheet.
 */
export const copyText: ((text: string) => Promise<void>) | null = async (text) => {
  await Clipboard.setStringAsync(text);
};
