import { describe, expect, it, vi } from 'vitest';
import { PRINT_MARGINS, printHtml } from '../print';

const { printAsync } = vi.hoisted(() => ({ printAsync: vi.fn(async (_options: unknown) => {}) }));
vi.mock('expo-print', () => ({ printAsync: (options: unknown) => printAsync(options) }));

describe('printHtml', () => {
  // Owner, 2026-12-09, on the iPhone PDF: "it could use a little margin". iOS ignores the CSS @page margin.
  it('passes 16 mm margins on every side, in points, to the print call', async () => {
    await printHtml('<p>x</p>');
    expect(PRINT_MARGINS).toEqual({ top: 45, right: 45, bottom: 45, left: 45 });
    expect(printAsync).toHaveBeenCalledWith({ html: '<p>x</p>', margins: PRINT_MARGINS });
  });

  it('takes the narrower margin of the lead sheet', async () => {
    await printHtml('<p>x</p>', 12);
    expect(printAsync).toHaveBeenLastCalledWith({ html: '<p>x</p>', margins: { top: 34, right: 34, bottom: 34, left: 34 } });
  });

  it('treats a closed dialog as no error', async () => {
    printAsync.mockRejectedValueOnce(new Error('Printing did not complete: cancelled'));
    await expect(printHtml('<p>x</p>')).resolves.toBeUndefined();
  });
});
