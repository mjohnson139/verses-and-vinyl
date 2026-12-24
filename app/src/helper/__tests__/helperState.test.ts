import type { Fs } from '../../store/fs';
import { describe, expect, it } from 'vitest';
import { createFakeFs } from '../../store/__tests__/fakeFs';
import { helperEnabled } from '../gate';
import { createHelperState } from '../helperState';
import { createMemoryKeyStore } from '../keyStore';
import { SETTINGS_FILE } from '../settings';

const ROOT = '/data';
const KEY = 'sk-ant-secret-0000001234';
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
    expect(state.getSnapshot()).toMatchObject({ enabled: false, keyTail: '1234' });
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
    expect(second.getSnapshot()).toMatchObject({ enabled: true, keyTail: '1234' });
    expect(files.has(`${ROOT}/${SETTINGS_FILE}`)).toBe(true);
    for (const text of files.values()) expect(text).not.toContain('secret');
  });

  it('removes a key left in the key store when there is no settings file (the app was deleted and installed again)', async () => {
    const { keys, open } = setup();
    await keys.set('anthropic', KEY);
    const state = open();
    await flush();
    expect(state.getSnapshot().keyTail).toBeNull();
    expect(await keys.get('anthropic')).toBeNull();
  });

  it('keeps a key saved before the first read ends', async () => {
    const { keys, open } = setup();
    await keys.set('anthropic', 'sk-ant-old-key-000000000000AAAA');
    const state = open();
    await state.saveKey(KEY);
    await flush();
    expect(state.getSnapshot().keyTail).toBe('1234');
    expect(await keys.get('anthropic')).toBe(KEY);
  });

  it('does not say a key is removed when the key store still has it', async () => {
    const { keys, open } = setup();
    const state = open();
    await state.saveKey(KEY);
    const stuck = { ...keys, remove: async () => undefined };
    const broken = createHelperState({ fs: createFakeFs().fs, root: ROOT, keys: stuck });
    await flush();
    await expect(broken.removeKey()).rejects.toThrow();
    expect(await keys.get('anthropic')).toBe(KEY);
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

  it('refuses a key that is too short', async () => {
    const state = setup().open();
    expect(await state.saveKey('sk-ant-short')).toBe(false);
    expect(state.getSnapshot().keyTail).toBeNull();
  });

  it('holds the switch in memory and says so when settings.json cannot be written', () => {
    const { fs } = createFakeFs();
    const broken: Fs = { ...fs, writeText: () => { throw new Error('disk full'); } };
    const state = createHelperState({ fs: broken, root: ROOT, keys: createMemoryKeyStore() });
    expect(state.setEnabled(true)).toBe(false);
    expect(state.getSnapshot().enabled).toBe(true);
  });

  it('lets a failing key store reject, and keeps the tail unchanged', async () => {
    const failing = { get: async () => null, set: async () => { throw new Error('x'); }, remove: async () => { throw new Error('x'); } };
    const state = createHelperState({ fs: createFakeFs().fs, root: ROOT, keys: failing });
    await expect(state.saveKey(KEY)).rejects.toThrow();
    await expect(state.removeKey()).rejects.toThrow();
    expect(state.getSnapshot().keyTail).toBeNull();
  });
});

describe('two providers (epic #162)', () => {
  const OR_KEY = 'sk-or-v1-secret-000000abcd';

  it('saves and removes the OpenRouter key for song demos with the helper off and Anthropic picked (#186)', async () => {
    const { open, keys } = setup();
    const state = open();
    expect(state.getSnapshot()).toMatchObject({ enabled: false, provider: 'anthropic' });
    expect(await state.saveKey(' short ', 'openrouter')).toBe(false);
    expect(await state.saveKey(` ${OR_KEY} `, 'openrouter')).toBe(true);
    expect(await keys.get('openrouter')).toBe(OR_KEY);
    expect(await keys.get('anthropic')).toBeNull();
    expect(state.keyTailFor('openrouter')).toBe('abcd');
    expect(state.getSnapshot().keyTail).toBeNull();
    expect(helperEnabled(state.getSnapshot())).toBe(false);
    await state.removeKey('openrouter');
    expect(await keys.get('openrouter')).toBeNull();
    expect(state.keyTailFor('openrouter')).toBeNull();
  });

  it('keeps one key for each provider, and the gate needs a model for OpenRouter', async () => {
    const { open, keys, files } = setup();
    const state = open();
    state.setEnabled(true);
    await state.saveKey(KEY);
    expect(helperEnabled(state.getSnapshot())).toBe(true);

    state.setProvider('openrouter');
    expect(state.getSnapshot()).toMatchObject({ provider: 'openrouter', keyTail: null });
    expect(helperEnabled(state.getSnapshot())).toBe(false);
    await state.saveKey(OR_KEY);
    expect(state.getSnapshot().keyTail).toBe('abcd');
    expect(helperEnabled(state.getSnapshot())).toBe(false);
    state.setModel('openai/gpt-5.6-terra');
    expect(helperEnabled(state.getSnapshot())).toBe(true);
    expect(await state.getKey()).toBe(OR_KEY);
    expect(await keys.get('anthropic')).toBe(KEY);

    // Back to Anthropic: its key is still there.
    state.setProvider('anthropic');
    expect(state.getSnapshot().keyTail).toBe('1234');
    expect(await state.getKey()).toBe(KEY);

    // No key in any file.
    for (const text of files.values()) {
      expect(text).not.toContain(KEY);
      expect(text).not.toContain(OR_KEY);
    }
  });

  it('remembers the provider and the model across a restart', async () => {
    const { open } = setup();
    const first = open();
    first.setEnabled(true);
    first.setProvider('openrouter');
    first.setModel('anthropic/claude-sonnet-5.5');
    await first.saveKey(OR_KEY);
    const second = open();
    await flush();
    expect(second.getSnapshot()).toEqual({ enabled: true, provider: 'openrouter', model: 'anthropic/claude-sonnet-5.5', keyTail: 'abcd' });
  });

  it('removes both providers’ keys on a fresh install', async () => {
    const { keys, open } = setup();
    await keys.set('anthropic', KEY);
    await keys.set('openrouter', OR_KEY);
    open();
    await flush();
    expect(await keys.get('anthropic')).toBeNull();
    expect(await keys.get('openrouter')).toBeNull();
  });
});
