import * as Clipboard from 'expo-clipboard';

/** Copy to the clipboard on iPhone, iPad and Android (owner, 2026-12-06: a Copy button on every export tab). */
export const copyText: ((text: string) => Promise<void>) | null = async (text) => {
  await Clipboard.setStringAsync(text);
};
