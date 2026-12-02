/**
 * The web build (automated tests only) downloads the file instead of opening
 * a share sheet, so the e2e smoke can open the zip and check it.
 */
export async function shareFile(fileName: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  const blob = new Blob([bytes as BlobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
