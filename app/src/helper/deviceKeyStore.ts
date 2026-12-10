import * as SecureStore from 'expo-secure-store';
import { keyName } from './keyStore';
import type { KeyStore } from './keyStore';

/** The device keychain. Only this device: a key is not copied to a new phone from a backup. */
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const deviceKeyStore: KeyStore = {
  get: (provider) => SecureStore.getItemAsync(keyName(provider), options),
  set: (provider, key) => SecureStore.setItemAsync(keyName(provider), key, options),
  remove: (provider) => SecureStore.deleteItemAsync(keyName(provider), options),
};
