import * as Print from 'expo-print';

/** Opens the system print dialog, which can also save a PDF. Closing the dialog is not an error. */
export async function printHtml(html: string): Promise<void> {
  try {
    await Print.printAsync({ html });
  } catch (e) {
    if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return;
    throw e;
  }
}
