import { createDemoStore, createMemoryDemoFiles } from './demoStore';
import type { DemoInfo } from './demoStore';

/** The web build is for tests only: demos stay in memory for the page's life. */
export const demoFiles = createMemoryDemoFiles();
export const demoStore = createDemoStore(demoFiles, 'mem');

// Tests seed demos (such as a record from an older app) on `__VV_E2E_DEMOS__`: { songId: [{ record, bytes }] }.
const seed = (globalThis as { __VV_E2E_DEMOS__?: Record<string, { record: { id: string; file: string }; bytes: number }[]> }).__VV_E2E_DEMOS__;
for (const [songId, list] of Object.entries(seed ?? {})) {
  demoFiles.mkdirp(`mem/demos/${songId}`);
  for (const { record, bytes } of list) {
    demoFiles.writeBytes(`mem/demos/${songId}/${record.file}`, new Uint8Array(bytes));
    demoFiles.writeText(`mem/demos/${songId}/${record.id}.json`, JSON.stringify(record));
  }
}

/** Tests read what "Open" would share from `__VV_E2E_OPENED__`. */
export async function openDemo(demo: DemoInfo, title: string): Promise<void> {
  const g = globalThis as { __VV_E2E_OPENED__?: { title: string; file: string; bytes: number }[] };
  (g.__VV_E2E_OPENED__ ??= []).push({ title, file: demo.file, bytes: demo.bytes });
}

/** The web build never prunes. */
export const isDeletedSong = (_songId: string): boolean => false;
