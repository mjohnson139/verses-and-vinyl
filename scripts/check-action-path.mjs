#!/usr/bin/env node
/**
 * The static check for R1 (epic #137, #146): every change a button or key makes goes through the action
 * catalog. It fails when a file in the app
 *   (a) imports a domain edit function (one that returns a changed song, album or line), by name, by re-export,
 *       or through a namespace import, or reaches into the domain's source with a deep or relative import,
 *   (b) names a store writer (saveSong, saveAlbum, deleteSong, deleteAlbum) other than through `commitState`,
 *       or imports deviceFs or a file-system package outside app/src/store, or
 *   (c) builds a changed song with an object spread, such as `{ ...song, title }` or `{ ...song, updatedAt }`.
 * A file that is allowed to do so is listed in ALLOW: each allowed line is named by a piece of its text, so a new
 * line in the same file still fails. An entry whose file or text is gone is reported too.
 * The domain functions are classified in scripts/domain-functions.json (a domain test keeps that list complete).
 * No dependencies: plain Node.
 *
 *   node scripts/check-action-path.mjs [root]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const FUNCTIONS = JSON.parse(readFileSync(new URL('./domain-functions.json', import.meta.url), 'utf8'));
/** The domain functions that return a changed song, album or line. Screens call the catalog's actions instead. */
export const EDIT_FUNCTIONS = FUNCTIONS.edit;

const WRITERS = 'saveSong|saveAlbum|deleteSong|deleteAlbum';
/** A writer used as a call (`store.saveSong(...)`), a bare name (a property, a shorthand, a destructuring), or a quoted index (`store['saveSong']`). */
const WRITE_USE = new RegExp(`\\.(${WRITERS})\\b|(?<![\\w.'"\`])(${WRITERS})(?![\\w'"\`])|\\[\\s*['"\`](${WRITERS})['"\`]\\s*\\]`);
const SPREAD_WRITE = /\{\s*\.\.\.[\w.]+\s*,\s*(title|key|bpm|sound|instrumental|sections|arrangement|profileId|updatedAt|trackIds)\s*[:,}]/g;
const MODULE_STATEMENT = /\b(import|export)\s+(type\s+)?([^;'"`]*?)\s*from\s*['"]([^'"]+)['"]/gs;
const DYNAMIC_IMPORT = /\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const DOMAIN = '@verses-and-vinyl/domain';
const isDeepDomain = (spec) => spec.startsWith(`${DOMAIN}/`) || spec.includes('domain/src');
const FS_MODULE = /(^|\/)(deviceFs|memoryFs|fs)(\.web)?$|^expo-file-system(\/.*)?$|^(node:)?fs(\/.*)?$/;

/**
 * The allowlist: files that may break a rule, each with the reason. These are not edits a button makes.
 *   imports: edit functions the file may import (or `songHelper.applyChanges`, used through the namespace).
 *   lines: text of each line that may break a rule (a write, an fs import, a spread). A new line still fails.
 */
export const ALLOW = {
  'app/src/store/core.ts': {
    lines: ['saveSong(song: Song)', 'deleteSong(id: ID)', 'saveAlbum(album: Album)', 'deleteAlbum(id: ID)', 'saveSong: (song)', 'deleteSong: (id)', 'saveAlbum: (album)', 'deleteAlbum: (id)'],
    imports: ['songFromVersion'],
    reason: 'The store itself: it defines the writers, and reads a version back as a song.',
  },
  'app/src/store/commitState.ts': {
    lines: ["Pick<Store, 'saveSong'", 'await store.saveSong(song)', 'await store.saveAlbum(album)', 'await store.deleteAlbum(id)', 'await store.deleteSong(id)'],
    reason: 'The one place that writes what an action changed.',
  },
  'app/src/library/restore.ts': {
    lines: ['saveSong: (song: Song)', 'saveAlbum?: (album: Album)', 'deps.saveAlbum &&', 'await deps.saveSong(op.song)', 'await deps.saveAlbum(album)'],
    reason: 'Restore from a backup writes the songs and albums it reads (not a button edit).',
  },
  'app/App.tsx': {
    lines: [
      'save: (song) => store.saveSong(song)', // autosave writes the editor song, which the actions produced
      'saveSong: (song) => store.saveSong(song)', // restore from a backup
      'saveAlbum: (album) => store.saveAlbum(album)', // restore from a backup
      'await store.deleteSong(song.id)', // blank-song cleanup when leaving the editor
      'await store.deleteSong(id)', // a row whose song the action could not find still goes
      "from './src/store/deviceFs'", // the helper's chat files
    ],
    reason: 'Autosave writes the editor song (what the actions produced); restore from a backup; blank-song cleanup; the song helper chat files.',
  },
  'app/src/screens/EditorScreen.tsx': { imports: ['touch'], reason: 'The editor history stamps each committed change with the time; the change itself came from an action.' },
  'app/src/editor/historySheet.ts': { imports: ['applyChanges'], reason: 'Restore from a saved version: versions are not in the app state.' },
  'app/src/helper/reviewPlay.ts': { imports: ['songHelper.applyChanges'], reason: 'Applying a helper review: becomes catalog calls when the helper goes through the catalog (epic #59).' },
  'app/src/helper/HelperSheet.tsx': { lines: ["from '../store/deviceFs'"], reason: 'The song helper chat files (epic #59), not songs.' },
  'app/src/helper/useHelper.ts': { lines: ["from '../store/deviceFs'"], reason: 'The song helper settings and chat files (epic #59), not songs.' },
  'app/src/library/shareFile.ts': { lines: ["from 'expo-file-system'"], reason: 'Writes a temporary file for the share sheet.' },
  'app/src/library/pickFiles.ts': { lines: ["from 'expo-file-system'"], reason: 'Reads the files the songwriter picks.' },
  'app/src/library/incomingShare.ts': { lines: ["from 'expo-file-system'"], reason: 'Reads the files shared into the app.' },
  'app/src/music/demoPlayer.ts': { lines: ["from 'expo-file-system'"], reason: 'Checks that a demo audio file exists before it plays (#176), not songs.' },
  'app/src/music/deviceDemos.ts': { lines: ["from 'expo-file-system'", "from '../store/deviceFs'"], reason: 'Song demo audio files and their records (#183), not songs.' },
  'app/src/music/useMusic.ts': { lines: ["from '../store/deviceFs'"], reason: 'The song demo settings in settings.json (#183), not songs.' },
  'app/src/music/notePlayer.ts': { lines: ["from 'expo-file-system'", "from '../store/deviceFs'"], reason: 'Piano sound files in the cache folder (#256), not songs.' },
  'app/src/music/useNotePlayer.ts': { lines: ["from '../store/deviceFs'"], reason: 'The key sound switch in settings.json (#256), not songs.' },
};

const SKIP_DIRS = new Set(['__tests__', 'e2e', 'node_modules']);

function sourceFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(path);
      } else if (/\.tsx?$/.test(name) && !/\.test\.|\.d\.ts$/.test(name)) out.push(path);
    }
  };
  walk(join(root, 'app', 'src'));
  out.push(join(root, 'app', 'App.tsx'));
  return out;
}

/** The files the check reads, relative to the root. */
export const scannedFiles = (root) => sourceFiles(root).map((p) => relative(root, p).split(sep).join('/'));

const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const blank = (m) => m.replace(/[^\n]/g, ' ');
/** The text with comments blanked out, so line numbers stay the same. */
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/.*$/gm, (m) => blank(m));

/** Every violation in one file's text: { line, message }. `allow` is the file's allowlist entry; `inStore` is true under app/src/store. */
export function checkText(text, allow = {}, inStore = false) {
  const found = [];
  const code = withoutComments(text);
  const lines = code.split('\n');
  const allowedImports = new Set(allow.imports ?? []);
  const lineAllowed = (n) => (allow.lines ?? []).some((piece) => lines[n - 1].includes(piece));
  const add = (line, message) => found.push({ line, message });
  const editName = (name) => EDIT_FUNCTIONS.includes(name) && !allowedImports.has(name);
  const namespaces = [];

  for (const m of code.matchAll(MODULE_STATEMENT)) {
    const [whole, kind, typeOnly, clause, spec] = m;
    const line = lineOf(code, m.index);
    if (isDeepDomain(spec)) {
      if (!lineAllowed(line)) add(line, `reaches into the domain's source with "${spec}": import from ${DOMAIN} and use the catalog`);
    } else if (spec === DOMAIN) {
      const ns = clause.match(/\*\s*as\s+(\w+)/);
      if (kind === 'export' && /^\s*\*\s*$/.test(clause)) add(line, `re-exports everything from ${DOMAIN}: re-export only what is not an edit function`);
      else if (ns) {
        if (kind === 'export') add(line, `re-exports the whole of ${DOMAIN} as ${ns[1]}`);
        else namespaces.push(ns[1]);
      } else {
        let at = 0;
        for (const raw of (clause.match(/\{([^}]*)\}/)?.[1] ?? '').split(',')) {
          const name = raw.replace(/^\s*type\s+/, '').split(/\s+as\s+/)[0].trim();
          if (editName(name)) add(lineOf(code, m.index + whole.indexOf(raw, at) + raw.indexOf(name)), `${kind}s the domain edit function ${name}: run the catalog action with runAction or runSongAction instead`);
          at += raw.length;
        }
      }
    } else if (!inStore && !typeOnly && FS_MODULE.test(spec) && !lineAllowed(line)) {
      add(line, `imports "${spec}" outside app/src/store: songs are written only by the store`);
    }
  }
  for (const m of code.matchAll(DYNAMIC_IMPORT)) {
    const line = lineOf(code, m.index);
    if ((m[1] === DOMAIN || isDeepDomain(m[1])) && !lineAllowed(line)) add(line, `loads "${m[1]}" at run time: import it by name and use the catalog`);
  }
  for (const ns of namespaces) {
    for (const m of code.matchAll(new RegExp(`(?<![\\w.])${ns}\\b(?!\\s*from)(\\.(\\w+))?`, 'g'))) {
      const line = lineOf(code, m.index);
      if (/^\s*import\b/.test(lines[line - 1])) continue;
      if (!m[2]) add(line, `uses the namespace ${ns} as a value: call the domain's functions by name`);
      else if (editName(m[2])) add(line, `calls the domain edit function ${ns}.${m[2]}: run the catalog action instead`);
    }
  }
  if (!allowedImports.has('songHelper.applyChanges')) {
    lines.forEach((line, i) => {
      if (/\bsongHelper\.applyChanges\b/.test(line)) add(i + 1, 'calls songHelper.applyChanges: run catalog actions instead');
    });
  }
  lines.forEach((line, i) => {
    if (WRITE_USE.test(line) && !lineAllowed(i + 1)) add(i + 1, 'names a store writer outside commitState: run an action, then commitState(store, before, after)');
  });
  for (const m of code.matchAll(SPREAD_WRITE)) {
    const line = lineOf(code, m.index);
    if (!lineAllowed(line)) add(line, 'builds a changed song with an object spread: run a catalog action instead');
  }
  return found.sort((a, b) => a.line - b.line);
}

/** Entries of the allowlist that no longer match anything in the file: a missing piece of text or import. */
export function staleEntries(text, allow) {
  return [
    ...(allow.lines ?? []).filter((piece) => !text.includes(piece)).map((piece) => `its line "${piece}" is gone`),
    ...(allow.imports ?? []).filter((name) => !text.includes(name)).map((name) => `its import ${name} is gone`),
  ];
}

/** All violations under `root` (the repo root), as { file, line, message } with file relative to the root. */
export function checkTree(root, allowlist = ALLOW) {
  const violations = [];
  const files = scannedFiles(root);
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8');
    const entry = allowlist[file];
    for (const v of checkText(text, entry, file.startsWith('app/src/store/'))) violations.push({ file, ...v });
    for (const why of entry ? staleEntries(text, entry) : []) violations.push({ file, line: 0, message: `allowlist entry is stale: ${why}` });
  }
  for (const file of Object.keys(allowlist)) {
    if (!files.includes(file)) violations.push({ file, line: 0, message: 'allowlist entry is stale: the file is not scanned or is gone' });
  }
  return violations;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? join(fileURLToPath(import.meta.url), '..', '..');
  const violations = checkTree(root);
  if (violations.length) {
    for (const v of violations) console.error(`${v.file}:${v.line}  ${v.message}`);
    console.error(`\n${violations.length} change(s) skip the action catalog (docs/plans/2026-12-12-albums-and-app-helper.md, "One path for every change").`);
    process.exit(1);
  }
  console.log('check-action-path: 0 changes skip the action catalog.');
}
