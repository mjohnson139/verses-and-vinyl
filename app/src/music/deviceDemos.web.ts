import { createDemoStore, createMemoryDemoFiles } from './demoStore';
import type { DemoInfo } from './demoStore';

/** The web build is for tests only: demos stay in memory for the page's life. */
export const demoFiles = createMemoryDemoFiles();
export const demoStore = createDemoStore(demoFiles, 'mem');

/** Tests read what "Open" would share from `__VV_E2E_OPENED__`. */
export async function openDemo(demo: DemoInfo, title: string): Promise<void> {
  const g = globalThis as { __VV_E2E_OPENED__?: { title: string; file: string; bytes: number }[] };
  (g.__VV_E2E_OPENED__ ??= []).push({ title, file: demo.file, bytes: demo.bytes });
}

/** The web build never prunes. */
export const isDeletedSong = (_songId: string): boolean => false;
