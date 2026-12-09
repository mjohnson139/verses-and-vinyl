import { TurboModuleRegistry } from 'react-native';
import type { TurboModule } from 'react-native';

/**
 * Copy to the clipboard on iPhone, iPad and Android with React Native's own
 * Clipboard module. It is deprecated in JavaScript but still built into
 * React Native 0.88, so the test apps already have it and no new build is
 * needed (owner, 2026-12-07: "Can't we just copy when we tap copy"). It is
 * looked up by name, not through the deprecated `Clipboard` export, so there
 * is no warning. If a later React Native drops it, this is null and Copy
 * falls back to the share sheet; `expo-clipboard` then replaces it (#98).
 */
interface ClipboardSpec extends TurboModule {
  readonly setString: (content: string) => void;
}

const native = TurboModuleRegistry.get<ClipboardSpec>('Clipboard');

export const copyText: ((text: string) => Promise<void>) | null = native
  ? async (text) => {
      native.setString(text);
    }
  : null;
