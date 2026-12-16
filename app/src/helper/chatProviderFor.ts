import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { anthropicProvider } from './anthropicProvider';
import type { ChatProvider, ToolProvider } from './chatProvider';
import { deviceKeyStore } from './deviceKeyStore';
import { openRouterProvider } from './openRouterProvider';
import { helperState } from './useHelper';

type Fetch = typeof fetch;

/**
 * The app's provider: the one picked in Settings (Anthropic by default, or OpenRouter, epic #162), with its key from
 * the key store. The web build is for tests only. A Playwright test may put its own provider on
 * `globalThis.__VV_E2E_PROVIDER__`, or its own fetch for OpenRouter on `globalThis.__VV_E2E_FETCH__` (init scripts),
 * so no test reaches the network.
 */
export function getChatProvider(): ChatProvider & ToolProvider {
  const g = globalThis as { __VV_E2E_PROVIDER__?: ChatProvider & ToolProvider; __VV_E2E_FETCH__?: Fetch };
  if (Platform.OS === 'web' && g.__VV_E2E_PROVIDER__) return g.__VV_E2E_PROVIDER__;
  // Native: `expo/fetch` streams the response body (SDK 58). Web keeps the browser's fetch.
  const nativeFetch = Platform.OS === 'web' ? undefined : (expoFetch as unknown as Fetch);
  if (helperState.getSnapshot().provider === 'openrouter') {
    const f = (Platform.OS === 'web' && g.__VV_E2E_FETCH__) || nativeFetch || ((url: string, init?: RequestInit) => fetch(url, init));
    return openRouterProvider(deviceKeyStore, () => helperState.getSnapshot().model, f as never);
  }
  return anthropicProvider(deviceKeyStore, undefined, nativeFetch);
}
