import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { color } from '../ui/theme';
import type { UpdatesPort } from './updater';

/** The real expo-updates calls. Off on web, in development and wherever updates are disabled (production). */
export function realUpdatesPort(): UpdatesPort {
  let enabled = false;
  try {
    enabled = Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;
  } catch {
    enabled = false;
  }
  return {
    enabled,
    check: async () => (await Updates.checkForUpdateAsync()).isAvailable,
    fetch: async () => (await Updates.fetchUpdateAsync()).isNew,
    // A soft screen in the page colour with a small spinner while the new version starts.
    reload: () => Updates.reloadAsync({ reloadScreenOptions: { backgroundColor: color.page, fade: true, spinner: { enabled: true, color: color.pink, size: 'small' } } }),
  };
}
