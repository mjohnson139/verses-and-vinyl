import { describe, expect, it } from 'vitest';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { helperEnabled } from '../gate';
import { createHelperState } from '../helperState';
import { createMemoryKeyStore } from '../keyStore';
import { SETTINGS_FILE } from '../settings';

const ROOT = '/data';
const KEY = 'sk-ant-secret-1234';
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const fake = createFakeFs();
  const keys = createMemoryKeyStore();
  const open = () => createHelperState({ fs: fake.fs, root: ROOT, keys });
  return { ...fake, keys, open };
}

describe('the gate', () => {
  it('is true only with the switch on and a key', () => {
    expect(helperEnabled({ enabled: false, keyTail: null })).toBe(false);
    expect(helperEnabled({ enabled: false, keyTail: '1234' })).toBe(false);
    expect(helperEnabled({ enabled: true, keyTail: null })).toBe(false);
    expect(helperEnabled({ enabled: true, keyTail: '1234' })).toBe(true);
  });
});

describe('helper state', () => {
  it('starts off with no key', () => {
    const state = setup().open();
    expect(helperEnabled(state.getSnapshot())).toBe(false);
  });

  it('opens the gate with the switch and a key, and closes it when the switch goes off, keeping the key', async () => {
    const { open, keys } = setup();
    const state = open();
    state.setEnabled(true);
    expect(helperEnabled(state.getSnapshot())).toBe(false);
    expect(await state.saveKey(`  ${KEY} `)).toBe(true);
    expect(helperEnabled(state.getSnapshot())).toBe(true);
    state.setEnabled(false);
    expect(helperEnabled(state.getSnapshot())).toBe(false);
    expect(await keys.get('anthropic')).toBe(KEY);
    state.setEnabled(true);
    expect(helperEnabled(state.getSnapshot())).toBe(true);
  });

  it('shows only the last 4 characters', async () => {
    const state = setup().open();
    await state.saveKey(KEY);
    expect(state.getSnapshot()).toEqual({ enabled: false, keyTail: '1234' });
    expect(JSON.stringify(state.getSnapshot())).not.toContain('secret');
  });

  it('refuses an empty key and removes a key', async () => {
    const state = setup().open();
    expect(await state.saveKey('   ')).toBe(false);
    await state.saveKey(KEY);
    await state.removeKey();
    expect(state.getSnapshot().keyTail).toBeNull();
    expect(await state.getKey()).toBeNull();
  });

  it('keeps the switch and the key across a restart, and never writes the key to a file', async () => {
    const { open, files } = setup();
    const first = open();
    first.setEnabled(true);
    await first.saveKey(KEY);
    const second = open();
    await flush();
    expect(second.getSnapshot()).toEqual({ enabled: true, keyTail: '1234' });
    expect(files.has(`${ROOT}/${SETTINGS_FILE}`)).toBe(true);
    for (const text of files.values()) expect(text).not.toContain('secret');
  });

  it('tells listeners when something changes', async () => {
    const state = setup().open();
    await flush();
    let calls = 0;
    const off = state.subscribe(() => calls++);
    state.setEnabled(true);
    await state.saveKey(KEY);
    off();
    state.setEnabled(false);
    expect(calls).toBe(2);
  });
});
