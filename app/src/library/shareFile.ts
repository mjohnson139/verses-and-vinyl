import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const UTI: Record<string, string> = { 'application/zip': 'public.zip-archive' };

/**
 * Writes the file to the app's cache and opens the system share sheet, where
 * the songwriter picks Files, iCloud Drive, Google Drive, email or anything
 * else. Nothing is sent anywhere until they choose. The last file is cleared
 * at the start of the next share, not at the end of this one: on Android the
 * app they picked may still be reading it after the sheet closes.
 */
export async function shareFile(fileName: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  const dir = new Directory(Paths.cache, 'backup');
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, fileName);
  file.create();
  file.writeSync(bytes);
  await Sharing.shareAsync(file.uri, { mimeType, UTI: UTI[mimeType], dialogTitle: fileName });
}
