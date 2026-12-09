/**
 * Loads the prototype's editing logic for the differential tests (#75).
 *
 * `prototype/index.html` is read at test time and its one inline script runs
 * in a Node `vm` context, so no copy of the prototype lives in the repo and
 * the reference cannot drift. Browser globals are inert stubs; nothing here
 * touches a network. Test-only: the domain package never imports this.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import type { Song } from '../../types';

const HTML = fileURLToPath(new URL('../../../../prototype/index.html', import.meta.url));

/** A callable object where every property is another inert proxy: stands in for the DOM. */
function inert(): unknown {
  const target = function () {};
  const proxy: unknown = new Proxy(target, {
    get: (_t, key) => (key === Symbol.toPrimitive ? () => '' : key === 'length' ? 0 : proxy),
    set: () => true,
    apply: () => proxy,
    construct: () => proxy as object,
  });
  return proxy;
}

export interface FakeKeyEvent {
  key: 'Enter' | 'Backspace';
  target: {
    dataset: { occ: string; sid: string; lid: string };
    selectionStart: number | null;
    selectionEnd: number | null;
  };
  preventDefault(): void;
}

export interface Prototype {
  /** Typing or pasting `value` into a line (the prototype's `onText`). Returns the song it committed. */
  onText(song: Song, sid: string, lid: string, value: string): Song;
  /** Enter or Backspace in a line (`onKey`). Returns the committed song, or null when nothing was committed. */
  onKey(song: Song, key: 'Enter' | 'Backspace', occ: string, sid: string, lid: string, cursor: number): Song | null;
  makeUnique(song: Song, occurrenceId: string): Song | null;
  moveOcc(song: Song, occurrenceId: string, delta: -1 | 1): Song | null;
  deleteOcc(song: Song, occurrenceId: string): Song | null;
  addSection(song: Song, kind: string): Song;
  repeatChorus(song: Song): Song;
}

/**
 * The script is one `{ ... }` block. Inside a block, calls resolve to block-scoped
 * bindings, so replacing a function from outside would change nothing. The
 * braces are stripped so declarations become globals of the context.
 */
function scriptText(): string {
  const html = readFileSync(HTML, 'utf8');
  const open = html.indexOf('<script>\n{');
  const close = html.lastIndexOf('}\n</script>');
  if (open < 0 || close < 0) throw new Error('prototype/index.html: inline script not found');
  let src = html.slice(open + '<script>\n{'.length, close);
  const rid = /const rid = \(\) => [^\n]*;\n/;
  const init = 'render();\nconnect();\nconnectAI();\n';
  if (!rid.test(src) || !src.includes(init)) throw new Error('prototype/index.html changed: update loadPrototype.ts');
  src = src.replace(rid, 'const rid = () => globalThis.__rid();\n'); // deterministic ids
  return src.replace(init, ''); // no startup render, storage or AI connection
}

export function loadPrototype(): Prototype {
  let n = 0;
  const stub = inert();
  const sandbox: Record<string, unknown> = {
    window: stub, document: stub, localStorage: stub, navigator: stub, location: stub,
    requestAnimationFrame: () => 0, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    console, __rid: () => `p${++n}`,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(scriptText(), ctx, { filename: 'prototype/index.html' });
  // Side effects the differential does not need. `commit` keeps the song, as the prototype's does.
  let committed: Song | null = null;
  const noop = () => {};
  for (const name of ['render', 'queueSave', 'flash', 'paintHeader', 'paintSave', 'paintToast', 'fitLyric', 'fitAll', 'setSong']) sandbox[name] = noop;
  sandbox.commit = (song: Song) => {
    committed = song;
    run('S.song = __c', { __c: song });
  };
  const run = (code: string, vars: Record<string, unknown> = {}) => {
    Object.assign(sandbox, vars);
    return vm.runInContext(code, ctx) as unknown;
  };
  const drive = (song: Song, code: string, vars: Record<string, unknown>): Song | null => {
    committed = null;
    run('S.song = __s; S.past = []; S.future = []; lastKey = null;', { __s: structuredClone(song) });
    run(code, vars);
    return committed;
  };
  return {
    onText: (song, sid, lid, value) =>
      drive(song, 'onText(__sid, __lid, __v, null)', { __sid: sid, __lid: lid, __v: value }) as Song,
    onKey: (song, key, occ, sid, lid, cursor) => {
      const event: FakeKeyEvent = {
        key, preventDefault: noop,
        target: { dataset: { occ, sid, lid }, selectionStart: cursor, selectionEnd: cursor },
      };
      return drive(song, 'onKey(__e)', { __e: event });
    },
    makeUnique: (song, oid) => drive(song, 'makeUnique(__o)', { __o: oid }),
    moveOcc: (song, oid, d) => drive(song, 'moveOcc(__o, __d)', { __o: oid, __d: d }),
    deleteOcc: (song, oid) => drive(song, 'deleteOcc(__o)', { __o: oid }),
    addSection: (song, kind) => drive(song, 'addSection(__k)', { __k: kind }) as Song,
    repeatChorus: (song) => drive(song, 'repeatChorus()', {}) as Song,
  };
}
