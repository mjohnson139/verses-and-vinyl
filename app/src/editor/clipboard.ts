/**
 * Copy to the clipboard. On iPhone, iPad and Android there is none for now:
 * a clipboard needs a native package, and a native package needs new test
 * builds before any update can reach them (owner, 2026-12-06: fast-track the
 * export). The share sheet has Copy, so the Export sheet shows Share only.
 */
export const copyText: ((text: string) => Promise<void>) | null = null;
