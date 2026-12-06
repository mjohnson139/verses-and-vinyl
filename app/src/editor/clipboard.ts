/**
 * Copy to the clipboard. On iPhone, iPad and Android there is none for now:
 * a clipboard needs a native package, and a native package needs new test
 * builds (owner, 2026-12-06: "We can use the share sheet for now"). There the
 * Copy button opens the share sheet, which has Copy. One-tap Copy waits for
 * the next native build.
 */
export const copyText: ((text: string) => Promise<void>) | null = null;
