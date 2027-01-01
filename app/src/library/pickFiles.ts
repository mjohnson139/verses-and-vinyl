import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { IncomingFile } from './restore';

// Every file: no system type covers ChordPro files, and Android labels many files as plain bytes. A file that is not a song is counted as unreadable.
const TYPES = '*/*';

/**
 * "Bring songs back in": the system file picker (Files, iCloud Drive, Google
 * Drive, Downloads), for a backup zip, song files or ChordPro files. Null when the
 * songwriter cancels. The picked files are copied to the cache, read, and
 * nothing is sent anywhere.
 */
export async function pickFiles(): Promise<IncomingFile[] | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: TYPES, multiple: true, copyToCacheDirectory: true });
  if (picked.canceled) return null;
  return Promise.all(picked.assets.map(async (a) => ({ name: a.name, bytes: await new File(a.uri).bytes() })));
}
