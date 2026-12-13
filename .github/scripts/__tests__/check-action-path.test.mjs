import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { ALLOW, checkText, checkTree, scannedFiles } from '../../../scripts/check-action-path.mjs';

const roots = [];
/** A repo-shaped folder with the given files. */
function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'action-path-'));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}
after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

const CLEAN = {
  'app/App.tsx': "import { isBlankSong } from '@verses-and-vinyl/domain';\nexport default function App() {}\n",
  'app/src/screens/A.tsx': "import { runAction } from '../store/actions';\nimport type { Song } from '@verses-and-vinyl/domain';\nconst x = { ...style, flex: 1 };\n",
};

/** Synthetic trees have no allowlist: the real one names real files. */
const check = (root) => checkTree(root, {});

describe('check-action-path', () => {
  it('passes a clean tree', () => {
    assert.deepEqual(check(tree(CLEAN)), []);
  });

  it('fails a screen that imports a domain edit function, with file and line', () => {
    const root = tree({ ...CLEAN, 'app/src/screens/B.tsx': "import {\n  displayTitle,\n  renameAlbum,\n} from '@verses-and-vinyl/domain';\n" });
    const v = check(root);
    assert.equal(v.length, 1);
    assert.deepEqual([v[0].file, v[0].line], ['app/src/screens/B.tsx', 3]);
    assert.match(v[0].message, /renameAlbum/);
  });

  it('fails a screen that writes to the store, in any way', () => {
    for (const code of ['store.saveSong(song);', 'await deps.deleteAlbum(id);', 'const w = { saveAlbum: (a) => 1 };']) {
      const v = check(tree({ ...CLEAN, 'app/src/screens/C.tsx': `function f() {\n  ${code}\n}\n` }));
      assert.equal(v.length, 1, code);
      assert.equal(v[0].line, 2);
    }
  });

  it('fails a title written by object spread', () => {
    const v = check(tree({ ...CLEAN, 'app/src/screens/D.tsx': 'const next = { ...latest.current, title };\n' }));
    assert.equal(v.length, 1);
  });

  it('ignores tests, e2e files, comments and strings about the rules', () => {
    const root = tree({
      ...CLEAN,
      'app/src/screens/__tests__/E.test.ts': "import { renameAlbum } from '@verses-and-vinyl/domain';\nstore.saveSong(s);\n",
      'app/e2e/x.ts': 'store.saveSong(s);\n',
      'app/src/screens/F.tsx': '// store.saveSong(song) is what commitState does\n/** deleteAlbum: x */\n',
    });
    assert.deepEqual(check(root), []);
  });

  it('allows the lines the allowlist names, and no more', () => {
    const allow = { 'app/src/screens/G.tsx': { lines: ['store.saveSong(s)'], imports: ['applyChanges'], reason: 'test' } };
    const ok = tree({ ...CLEAN, 'app/src/screens/G.tsx': "import { applyChanges } from '@verses-and-vinyl/domain';\nstore.saveSong(s);\n" });
    assert.deepEqual(checkTree(ok, allow), []);
    const more = tree({ ...CLEAN, 'app/src/screens/G.tsx': "import { applyChanges, moveTrack } from '@verses-and-vinyl/domain';\nstore.saveSong(s);\nstore.saveSong(other);\nstore.deleteSong(s);\n" });
    assert.equal(checkTree(more, allow).length, 3);
  });

  it('flags allowlist entries whose file or text is gone', () => {
    const allow = { 'app/src/screens/G.tsx': { lines: ['store.saveSong(s)'], reason: 'test' }, 'app/src/screens/Gone.tsx': { reason: 'test' } };
    const v = checkTree(tree({ ...CLEAN, 'app/src/screens/G.tsx': 'const x = 1;\n' }), allow);
    assert.equal(v.length, 2);
    assert.ok(v.every((x) => /stale/.test(x.message)));
  });

  it('fails a re-export of an edit function, and a re-export of everything', () => {
    for (const code of ["export { renameAlbum } from '@verses-and-vinyl/domain';", "export { addLine as add } from '@verses-and-vinyl/domain';", "export * from '@verses-and-vinyl/domain';"]) {
      assert.equal(checkText(code + '\n').length, 1, code);
    }
    assert.equal(checkText("export { displayTitle } from '@verses-and-vinyl/domain';\n").length, 0);
  });

  it('fails a namespace import that calls an edit function or is used as a value', () => {
    const v = checkText("import * as d from '@verses-and-vinyl/domain';\nconst a = d.displayTitle(s);\nconst b = d.addLine(s);\nconst c = d;\n");
    assert.deepEqual(v.map((x) => x.line), [3, 4]);
  });

  it('fails deep and relative imports of the domain source', () => {
    for (const spec of ['@verses-and-vinyl/domain/src/song', '@verses-and-vinyl/domain/song', '../../../domain/src/albums']) {
      assert.equal(checkText(`import { x } from '${spec}';\n`).length, 1, spec);
    }
    assert.equal(checkText("const m = await import('@verses-and-vinyl/domain/src/song');\n").length, 1);
  });

  it('fails a writer reached by index, by destructuring or as a shorthand', () => {
    for (const code of ["store['saveSong'](s);", 'const { saveSong } = store;', 'const w = { saveAlbum };', 'function f({ deleteSong }) {}', 'store["deleteAlbum"](id);']) {
      assert.equal(checkText(code + '\n').length, 1, code);
    }
    assert.equal(checkText("runAction(state, 'deleteAlbum', input);\n").length, 0);
  });

  it('fails an fs import outside app/src/store, but not a type import or one inside the store', () => {
    assert.equal(checkText("import { deviceFs } from '../store/deviceFs';\n").length, 1);
    assert.equal(checkText("import { File } from 'expo-file-system';\n").length, 1);
    assert.equal(checkText("import { writeFileSync } from 'node:fs';\n").length, 1);
    assert.equal(checkText("import type { FileSystem } from '../store/fs';\n").length, 0);
    assert.equal(checkText("import { File } from 'expo-file-system';\n", {}, true).length, 0);
  });

  it('fails a spread over several lines, and one that sets updatedAt', () => {
    assert.equal(checkText('const a = {\n  ...song,\n  sections: next,\n};\n').length, 1);
    assert.equal(checkText('const a = { ...song, updatedAt: now };\n').length, 1);
    assert.equal(checkText('const a = { ...style, flex: 1 };\n').length, 0);
  });

  it('checkText reads inline type imports and renames', () => {
    const v = checkText("import { type Song, addLine as add } from '@verses-and-vinyl/domain';\n");
    assert.equal(v.length, 1);
  });

  it('every allowlist entry has a reason', () => {
    for (const [file, entry] of Object.entries(ALLOW)) assert.ok(entry.reason?.length > 10, file);
  });

  it('the real tree has 0 violations (R1)', () => {
    const root = join(import.meta.dirname, '..', '..', '..');
    assert.deepEqual(checkTree(root), []);
  });

  it('the real tree scan reads the app: at least 50 files, App.tsx among them', () => {
    const files = scannedFiles(join(import.meta.dirname, '..', '..', '..'));
    assert.ok(files.length >= 50, `${files.length} files`);
    assert.ok(files.includes('app/App.tsx'));
  });

  it('the command exits 1 with the file and line for a violation', () => {
    const root = tree({ ...CLEAN, 'app/src/screens/H.tsx': 'store.saveAlbum(a);\n' });
    const script = join(import.meta.dirname, '..', '..', '..', 'scripts', 'check-action-path.mjs');
    assert.throws(() => execFileSync('node', [script, root], { stdio: 'pipe' }), (e) => e.status === 1 && /app\/src\/screens\/H\.tsx:1/.test(String(e.stderr)));
  });
});
