/** Web (tests and previews only): print the sheet from a new window. */
export async function printHtml(html: string): Promise<void> {
  const win = window.open('', '_blank');
  if (!win) throw new Error('Popup blocked');
  win.document.write(html);
  win.document.close();
  win.print();
}
