/** Copy to the clipboard in a browser (the web build, for tests). */
export const copyText: ((text: string) => Promise<void>) | null = (text) => navigator.clipboard.writeText(text);
