import * as Print from 'expo-print';
import { PRINT_MARGIN_MM } from '@verses-and-vinyl/domain';

/** iOS prints to the edge of the page unless the margins are given here, in points; it ignores the CSS `@page` margin. */
function printMargins(mm: number) {
  const pt = Math.round((mm / 25.4) * 72);
  return { top: pt, right: pt, bottom: pt, left: pt };
}
export const PRINT_MARGINS = printMargins(PRINT_MARGIN_MM);

/** Opens the system print dialog, which can also save a PDF. Closing the dialog is not an error. */
export async function printHtml(html: string, marginMm = PRINT_MARGIN_MM): Promise<void> {
  try {
    await Print.printAsync({ html, margins: printMargins(marginMm) });
  } catch (e) {
    if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return;
    throw e;
  }
}
