/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';

// Epic #88, rows R1, R2 and R11 (issue #89): the History sheet uses the app's colours, nothing in it moves on its
// own, and its one moment of joy has the demo's values. The checks read the source, since unit tests cannot render.
const src = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(src, file), 'utf8');
const historyFiles = fs
  .readdirSync(path.join(src, 'editor'))
  .filter((f) => /^History.*\.tsx?$/.test(f))
  .map((f) => `editor/${f}`);
const calmFiles = [...historyFiles, 'ui/Vinyl.tsx'];

describe('the History sheet uses only the app colours (R1)', () => {
  it.each(['editor/HistorySheet.tsx', 'ui/Vinyl.tsx'])('%s has no hex or rgb colour of its own', (file) => {
    const code = read(file);
    expect(code.match(/['"`]#[0-9a-f]{3,8}['"`]/gi) ?? []).toEqual([]);
    expect(code.match(/\brgba?\s*\(/gi) ?? []).toEqual([]);
  });
});

describe('the History sheet is calm (R2)', () => {
  it('finds the History files', () => {
    expect(historyFiles).toContain('editor/HistorySheet.tsx');
  });
  it.each(calmFiles)('%s has no repeating animation and no bounce', (file) => {
    const code = read(file);
    expect(code).not.toMatch(/withRepeat/);
    expect(code).not.toMatch(/spring\.bounce/);
  });
});

describe('the History motion matches the demo (R11)', () => {
  const motion = read('ui/motion.ts');
  const block = /export const history = \{([\s\S]*?)\} as const;/.exec(motion)?.[1] ?? '';
  const value = (key: string) => new RegExp(`\\b${key}: ([^,\\n]+)`).exec(block)?.[1]?.trim();

  it('slides a new row 14 pt down in 380 ms', () => {
    expect(value('slideIn')).toBe('380');
    expect(value('slideFrom')).toBe('14');
  });
  it('turns its record from -180° in 600 ms', () => {
    expect(value('halfTurn')).toBe('600');
    expect(value('turnFrom')).toBe('-180');
  });
  it('uses cubic-bezier(0.2, 0.8, 0.2, 1)', () => {
    expect(block).toMatch(/curve: \[0\.2, 0\.8, 0\.2, 1\] as const/);
    expect(motion).toMatch(/historyEasing = Easing\.bezier\(\.\.\.history\.curve\)/);
  });
  it('every History animation follows Reduce Motion', () => {
    const sheet = read('editor/HistorySheet.tsx');
    // Each withTiming call and the entering builder name ReduceMotion.System themselves.
    const timings = [...sheet.matchAll(/withTiming\(([^)]*\{[^}]*\})\)/g)].map((m) => m[1]!);
    expect(timings.length).toBeGreaterThan(0);
    for (const t of timings) expect(t).toMatch(/reduceMotion: ReduceMotion\.System/);
    expect(sheet).toMatch(/\.easing\(historyEasing\)\s*\.reduceMotion\(ReduceMotion\.System\)/);
  });
});

// Owner, 2026-12-09, on the cd3c9ae iOS preview build: the name field drew its placeholder too low and cut it off.
// The web build can't show it, so this checks the style that caused it.
describe('the name field keeps its placeholder whole on iOS', () => {
  const sheet = read('ui/TextField.tsx');
  const input = (/\n  input: \{([\s\S]*?)\n  \},/.exec(sheet)?.[1] ?? '').replace(/^\s*\/\/.*$/gm, '');
  it('has a fixed height and no vertical padding', () => {
    expect(input).toMatch(/height: 44/);
    expect(input).toMatch(/paddingVertical: 0/);
  });
  it('is the field the History sheet and Settings use', () => {
    expect(read('editor/HistorySheet.tsx')).toMatch(/<TextField\b/);
    expect(read('screens/SettingsScreen.tsx')).toMatch(/<TextField\b/);
  });
  it('is not a flex child itself and sets textAlignVertical on Android only', () => {
    expect(input).not.toMatch(/\bflex: /);
    expect(input.replace(/\.\.\.\(Platform\.OS === 'android'[^\n]*/, '')).not.toMatch(/textAlignVertical/);
  });
});

// Owner, 2026-12-10, on the 0b577ee iOS preview build: the Settings key field still drew its hint low and cut it off.
// Root cause: React Native 0.88 reuses native text input views, and a one-line input keeps the line height of the
// last input that used the view (react-native issue #59132). `lineBreakModeIOS` gives the hint its own paragraph style.
describe('every one-line text input keeps its hint centred on iOS', () => {
  const files = (dir: string): string[] =>
    fs.readdirSync(path.join(src, dir), { withFileTypes: true }).flatMap((e) => {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' ? [] : files(rel);
      return /\.tsx$/.test(e.name) ? [rel] : [];
    });
  // The song title sets its own lineHeight, which also gives it a paragraph style.
  const ownLineHeight = new Set(['song-title']);
  it('is multiline, sets lineBreakModeIOS, or sets its own lineHeight', () => {
    const bad: string[] = [];
    for (const file of files('.')) {
      for (const m of read(file).matchAll(/<TextInput\b([\s\S]*?)\/>/g)) {
        const block = m[1];
        const id = /testID="([^"]+)"/.exec(block)?.[1] ?? '';
        if (/\bmultiline\b/.test(block) || /lineBreakModeIOS=/.test(block) || ownLineHeight.has(id)) continue;
        bad.push(`${file} ${id}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('is on the shared text field', () => {
    expect(read('ui/TextField.tsx')).toMatch(/lineBreakModeIOS="tail"/);
  });
});
