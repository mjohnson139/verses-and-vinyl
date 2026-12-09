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
    expect(code.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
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
    const animations = sheet.match(/withTiming\(|\.duration\(/g) ?? [];
    const reduce = sheet.match(/ReduceMotion\.System/g) ?? [];
    expect(animations.length).toBeGreaterThan(0);
    expect(reduce.length).toBeGreaterThanOrEqual(animations.length);
  });
});
