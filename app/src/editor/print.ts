import * as Print from 'expo-print';
import { PRINT_MARGIN_MM } from '@verses-and-vinyl/domain';

/** iOS prints to the edge of the page unless the margins are given here, in points; it ignores the CSS `@page` margin. */
const MARGIN_PT = Math.round((PRINT_MARGIN_MM / 25.4) * 72);
export const PRINT_MARGINS = { top: MARGIN_PT, right: MARGIN_PT, bottom: MARGIN_PT, left: MARGIN_PT };

/** Opens the system print dialog, which can also save a PDF. Closing the dialog is not an error. */
export async function printHtml(html: string): Promise<void> {
  try {
    await Print.printAsync({ html, margins: PRINT_MARGINS });
  } catch (e) {
    if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return;
    throw e;
  }
}
