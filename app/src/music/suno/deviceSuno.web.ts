import { returnUrl, RETURN_SCHEMES } from './config';
import { createMemorySecretStore } from './secretStore';
import { createSunoAuth } from './sunoAuth';
import type { FetchFn } from './sunoAuth';
import { createSunoClient } from './sunoClient';

/** The web build is for tests only. A test gives its own fetch on `__VV_E2E_FETCH__`, so nothing leaves the page. */
export const sunoFetch: FetchFn = (url, init) => {
  const g = globalThis as { __VV_E2E_FETCH__?: FetchFn };
  return g.__VV_E2E_FETCH__ ? g.__VV_E2E_FETCH__(url, init) : fetch(url, init);
};

export const sunoAuth = createSunoAuth({
  fetchImpl: sunoFetch,
  secrets: createMemorySecretStore(),
  random: (n) => crypto.getRandomValues(new Uint8Array(n)),
  now: () => Date.now(),
  redirect: returnUrl('preview'),
  scheme: RETURN_SCHEMES.preview,
});
export const sunoClient = createSunoClient({ fetchImpl: sunoFetch, auth: sunoAuth, version: 'test' });

/** Tests read each page the app would open from `__VV_E2E_WEB__`. Nothing opens. */
export const openWeb = async (url: string): Promise<void> => {
  const g = globalThis as { __VV_E2E_WEB__?: string[] };
  (g.__VV_E2E_WEB__ ??= []).push(url);
};

/** Tests open the app with an address through a `vv-e2e-link` event. */
export function onAppLink(listener: (url: string) => void): () => void {
  const on = (e: Event) => listener((e as CustomEvent<string>).detail);
  window.addEventListener('vv-e2e-link', on);
  return () => window.removeEventListener('vv-e2e-link', on);
}
