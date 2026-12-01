import { describe, expect, it, vi } from 'vitest';
import { createUpdater, type UpdatesPort } from '../updater';

function port(over: Partial<UpdatesPort> = {}) {
  const p = {
    enabled: true,
    check: vi.fn(async () => true),
    fetch: vi.fn(async () => true),
    reload: vi.fn(async () => {}),
    ...over,
  };
  return p;
}

describe('updater', () => {
  it('does nothing when updates are off (production, development, web)', async () => {
    const p = port({ enabled: false });
    const u = createUpdater(p, () => 0);
    expect(await u.onForeground()).toBe('off');
    expect(await u.checkNow()).toBe('off');
    expect(await u.applyIfReady(async () => {})).toBe(false);
    expect(p.check).not.toHaveBeenCalled();
    expect(p.reload).not.toHaveBeenCalled();
  });

  it('on foreground, checks and downloads an update, but does not reload by itself', async () => {
    const p = port();
    const u = createUpdater(p, () => 0);
    expect(await u.onForeground()).toBe('ready');
    expect(p.fetch).toHaveBeenCalledTimes(1);
    expect(p.reload).not.toHaveBeenCalled();
  });

  it('reports none when the server has nothing new, and downloads nothing', async () => {
    const p = port({ check: vi.fn(async () => false) });
    expect(await createUpdater(p, () => 0).onForeground()).toBe('none');
    expect(p.fetch).not.toHaveBeenCalled();
  });

  it('reports none when the download is not new', async () => {
    const p = port({ fetch: vi.fn(async () => false) });
    expect(await createUpdater(p, () => 0).onForeground()).toBe('none');
  });

  it('skips a foreground check within the interval, but a long-press checks anyway', async () => {
    let t = 0;
    const p = port({ check: vi.fn(async () => false) });
    const u = createUpdater(p, () => t, 30_000);
    await u.onForeground();
    t = 10_000;
    expect(await u.onForeground()).toBe('busy');
    expect(await u.checkNow()).toBe('none');
    t = 70_000;
    expect(await u.onForeground()).toBe('none');
    expect(p.check).toHaveBeenCalledTimes(3);
  });

  it('runs one check at a time', async () => {
    let release = (_: boolean) => {};
    const p = port({ check: vi.fn(() => new Promise<boolean>((r) => (release = r))) });
    const u = createUpdater(p, () => 0);
    const a = u.checkNow();
    const b = u.checkNow();
    release(false);
    expect(await a).toBe('none');
    expect(await b).toBe('none');
    expect(p.check).toHaveBeenCalledTimes(1);
  });

  it('turns an error into a result, never a throw', async () => {
    const p = port({ check: vi.fn(async () => Promise.reject(new Error('offline'))) });
    expect(await createUpdater(p, () => 0).onForeground()).toBe('error');
  });

  it('applies a ready update at a safe moment, saving first, once', async () => {
    const order: string[] = [];
    const p = port({ reload: vi.fn(async () => void order.push('reload')) });
    const u = createUpdater(p, () => 0);
    expect(await u.applyIfReady(async () => void order.push('save'))).toBe(false);
    await u.onForeground();
    expect(await u.applyIfReady(async () => void order.push('save'))).toBe(true);
    expect(await u.applyIfReady(async () => void order.push('save'))).toBe(false);
    expect(order).toEqual(['save', 'reload']);
  });

  it('does not reload when saving first fails, and can try again', async () => {
    const p = port();
    const u = createUpdater(p, () => 0);
    await u.onForeground();
    expect(await u.applyIfReady(async () => Promise.reject(new Error('disk')))).toBe(false);
    expect(p.reload).not.toHaveBeenCalled();
    expect(await u.applyIfReady(async () => {})).toBe(true);
  });
});

describe('offering an update', () => {
  it('offers a downloaded update until it is dismissed', async () => {
    const u = createUpdater(port(), () => 0);
    expect(u.shouldOffer()).toBe(false);
    await u.onForeground();
    expect(u.shouldOffer()).toBe(true);
    u.dismiss();
    expect(u.shouldOffer()).toBe(false);
  });

  it('a dismissed update is not offered again on foreground, only when asked', async () => {
    let t = 0;
    const p = port();
    const u = createUpdater(p, () => t);
    await u.onForeground();
    u.dismiss();
    t = 60_000;
    expect(await u.onForeground()).toBe('ready');
    expect(u.shouldOffer()).toBe(false);
    expect(await u.checkNow()).toBe('ready');
    expect(u.shouldOffer()).toBe(true);
    expect(p.fetch).toHaveBeenCalledTimes(1);
  });

  it('never reloads unless asked to apply', async () => {
    const p = port();
    const u = createUpdater(p, () => 0);
    await u.onForeground();
    await u.checkNow();
    expect(p.reload).not.toHaveBeenCalled();
  });

  it('stops offering once applying', async () => {
    let finish = () => {};
    const p = port({ reload: vi.fn(() => new Promise<void>((r) => (finish = r))) });
    const u = createUpdater(p, () => 0);
    await u.onForeground();
    const applied = u.applyIfReady(async () => {});
    await Promise.resolve();
    await Promise.resolve();
    expect(u.shouldOffer()).toBe(false);
    finish();
    expect(await applied).toBe(true);
  });
});

describe('checkMessage', () => {
  it('says what a long-press found', async () => {
    const { checkMessage } = await import('../updater');
    expect(checkMessage('none')).toBe('Up to date');
    expect(checkMessage('ready')).toBe('A new version is ready');
    expect(checkMessage('off')).toBe('Updates are off in this build');
    expect(checkMessage('error')).toBe("Couldn't check for an update");
    expect(checkMessage('busy')).toBe('Checking for an update…');
  });
});
