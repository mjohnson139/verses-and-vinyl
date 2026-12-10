import { Platform } from 'react-native';
import { anthropicProvider } from './anthropicProvider';
import type { ChatProvider } from './chatProvider';
import { deviceKeyStore } from './deviceKeyStore';

/**
 * The app's provider: Anthropic, with the key from the key store. The web build is for tests only, and a Playwright
 * test may put its own provider on `globalThis.__VV_E2E_PROVIDER__` (an init script), so no test reaches the network.
 */
export function getChatProvider(): ChatProvider {
  const injected = (globalThis as { __VV_E2E_PROVIDER__?: ChatProvider }).__VV_E2E_PROVIDER__;
  if (Platform.OS === 'web' && injected) return injected;
  return anthropicProvider(deviceKeyStore);
}
