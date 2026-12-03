import { File } from 'expo-file-system';
import { useIncomingShare } from 'expo-sharing';
import { useEffect, useRef } from 'react';
import type { IncomingFile } from './restore';

/**
 * Files sent to the app from another app's share sheet ("send to" from
 * Files, Mail or Drive), through expo-sharing's share extension (iOS) or
 * share intent (Android). Each batch is read into memory, then the shared
 * copies are cleared, and `onFiles` gets the files once. Text and links are
 * ignored.
 */
export function useIncomingFiles(onFiles: (files: IncomingFile[]) => void): void {
  const { resolvedSharedPayloads, isResolving, clearSharedPayloads } = useIncomingShare();
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  }, [onFiles]);
  useEffect(() => {
    if (isResolving || !resolvedSharedPayloads.length) return;
    const files = resolvedSharedPayloads.flatMap((p): IncomingFile[] => {
      if (!p.contentUri || p.contentType === 'text' || p.contentType === 'website') return [];
      const name = p.originalName ?? p.contentUri.split('/').pop() ?? 'file';
      try {
        return [{ name, bytes: new File(p.contentUri).bytesSync() }];
      } catch {
        return [{ name, bytes: new Uint8Array() }]; // counted as a file that couldn't be read
      }
    });
    clearSharedPayloads();
    // An empty list still reports, so the songwriter hears that nothing could be read.
    latest.current(files);
  }, [resolvedSharedPayloads, isResolving, clearSharedPayloads]);
}
