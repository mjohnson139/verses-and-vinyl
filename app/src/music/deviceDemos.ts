import { Directory, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { isTombstone } from '@verses-and-vinyl/domain';
import { deviceFs, storeRoot } from '../store/deviceFs';
import { createDemoStore } from './demoStore';
import type { DemoFiles, DemoInfo } from './demoStore';

const files: DemoFiles = {
  writeBytes(path, bytes) {
    const file = new File(path);
    if (!file.exists) file.create();
    file.writeSync(bytes);
  },
  readText: deviceFs.readText,
  writeText: deviceFs.writeText,
  move: deviceFs.move,
  remove: deviceFs.remove,
  removeDir(path) {
    const dir = new Directory(path);
    if (dir.exists) dir.delete();
  },
  list: deviceFs.list,
  mkdirp: deviceFs.mkdirp,
};

export const demoStore = createDemoStore(files, storeRoot);

const UTI: Record<string, string> = { 'audio/mpeg': 'public.mp3', 'audio/wav': 'com.microsoft.waveform-audio', 'audio/flac': 'org.xiph.flac' };

/**
 * Opens the demo in the system share sheet. On iOS the sheet plays it in its preview, and the songwriter can save
 * it to Files or send it on. Nothing leaves the device unless they pick a place. An in-app player needs a native
 * module (`expo-audio`), so it comes in a later build.
 */
export async function openDemo(demo: DemoInfo, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(demoStore.pathOf(demo), { mimeType: demo.mime, UTI: UTI[demo.mime], dialogTitle: title });
}

/** True only when the song's file is a tombstone: the songwriter deleted it. A missing or unreadable file is not. */
export function isDeletedSong(songId: string): boolean {
  try {
    const text = deviceFs.readText(`${storeRoot}/songs/${songId}.json`);
    return text !== null && isTombstone(JSON.parse(text));
  } catch {
    return false;
  }
}
