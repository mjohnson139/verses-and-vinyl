import { uuid } from 'expo';
import { fetch as expoFetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { Linking } from 'react-native';
import { readBuildInfo } from '../../build/buildInfo';
import { returnUrl, RETURN_SCHEMES } from './config';
import type { ReturnApp } from './config';
import type { SecretStore } from './secretStore';
import { createSunoAuth } from './sunoAuth';
import type { FetchFn } from './sunoAuth';
import { createSunoClient } from './sunoClient';

/** The device keychain. Only this device: the sign-in is not copied to a new phone from a backup. */
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const secrets: SecretStore = {
  get: (name) => SecureStore.getItemAsync(`suno.${name}`, options),
  set: (name, value) => SecureStore.setItemAsync(`suno.${name}`, value, options),
  remove: (name) => SecureStore.deleteItemAsync(`suno.${name}`, options),
};

/**
 * Random bytes from the system's own UUID maker (`uuid.v4`, native: no new package). Each UUID holds 122 random bits
 * in 16 bytes, so the 24 and 32 bytes of a sign-in hold well over the 128 bits it needs.
 */
function random(n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let at = 0; at < n; at += 16) {
    const hex = uuid.v4().replace(/-/g, '');
    for (let i = 0; i < 16 && at + i < n; i++) out[at + i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

const build = readBuildInfo();
const app: ReturnApp = build.channel === 'preview' ? 'preview' : 'app';
export const sunoFetch = expoFetch as unknown as FetchFn;

export const sunoAuth = createSunoAuth({ fetchImpl: sunoFetch, secrets, random, now: () => Date.now(), redirect: returnUrl(app), scheme: RETURN_SCHEMES[app] });
export const sunoClient = createSunoClient({ fetchImpl: sunoFetch, auth: sunoAuth, version: build.version ?? '0' });

/** Opens Suno's sign-in, or a song's page, in the browser. */
export const openWeb = (url: string): Promise<void> => Linking.openURL(url).then(() => undefined);

/** Calls back with each address that opens the app, also the one that started it. */
export function onAppLink(listener: (url: string) => void): () => void {
  void Linking.getInitialURL()
    .then((url) => {
      if (url) listener(url);
    })
    .catch(() => undefined);
  const sub = Linking.addEventListener('url', (e) => listener(e.url));
  return () => sub.remove();
}
