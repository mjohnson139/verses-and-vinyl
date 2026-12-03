import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import type { IncomingFile } from './restore';

// Android often labels a zip or JSON file from Drive or a download as plain bytes.
const TYPES = Platform.OS === 'android' ? ['application/zip', 'application/json', 'application/octet-stream'] : ['application/zip', 'application/json'];

/**
 * "Bring songs back in": the system file picker (Files, iCloud Drive, Google
 * Drive, Downloads), for a backup zip or song files. Null when the
 * songwriter cancels. The picked files are copied to the cache, read, and
 * nothing is sent anywhere.
 */
export async function pickFiles(): Promise<IncomingFile[] | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: TYPES, multiple: true, copyToCacheDirectory: true });
  if (picked.canceled) return null;
  return Promise.all(picked.assets.map(async (a) => ({ name: a.name, bytes: await new File(a.uri).bytes() })));
}
