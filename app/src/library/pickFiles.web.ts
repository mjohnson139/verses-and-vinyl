import type { IncomingFile } from './restore';

/**
 * The web build (automated tests only) opens the browser's file chooser, so
 * the e2e smoke can bring back in the zip it just downloaded.
 */
export function pickFiles(): Promise<IncomingFile[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.zip,.json,.cho,.crd,.chopro,.chordpro,.chord,.pro,.txt,application/zip,application/json,text/plain';
    input.style.display = 'none';
    const done = (files: IncomingFile[] | null) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('cancel', () => done(null));
    input.addEventListener('change', () => {
      const list = Array.from(input.files ?? []);
      if (!list.length) return done(null);
      void Promise.all(list.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))).then(done, () => done(null));
    });
    document.body.appendChild(input);
    input.click();
  });
}
