import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { anthropicProvider } from './anthropicProvider';
import type { ChatProvider, ToolProvider } from './chatProvider';
import { deviceKeyStore } from './deviceKeyStore';

/**
 * The app's provider: Anthropic, with the key from the key store. The web build is for tests only, and a Playwright
 * test may put its own provider on `globalThis.__VV_E2E_PROVIDER__` (an init script), so no test reaches the network.
 */
export function getChatProvider(): ChatProvider & ToolProvider {
  const injected = (globalThis as { __VV_E2E_PROVIDER__?: ChatProvider & ToolProvider }).__VV_E2E_PROVIDER__;
  if (Platform.OS === 'web' && injected) return injected;
  // Native: `expo/fetch` streams the response body (SDK 58); the global fetch there is already it, so this makes it explicit.
  // Web keeps the browser's fetch.
  return anthropicProvider(deviceKeyStore, undefined, Platform.OS === 'web' ? undefined : (expoFetch as unknown as typeof fetch));
}
