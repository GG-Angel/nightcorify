import { assert, expect, it, vi } from 'vitest';
import { readStorage, removeStorage, watchStorage, writeStorage } from '@/extension/browser-local-storage';

type ChangeHandler = (changes: Record<string, unknown>, area: string) => void;

const { get, set, remove, addListener, removeListener } = vi.hoisted(() => ({
  get: vi.fn<(key: string) => Promise<Record<string, unknown>>>(),
  set: vi.fn<(items: Record<string, unknown>) => Promise<void>>(),
  remove: vi.fn<(key: string) => Promise<void>>(),
  addListener: vi.fn<(handler: ChangeHandler) => void>(),
  removeListener: vi.fn<(handler: ChangeHandler) => void>(),
}));

vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get, set, remove }, onChanged: { addListener, removeListener } } },
}));

it('reads a local value without replacing a false or missing value', async () => {
  get.mockResolvedValueOnce({ scheme: false }).mockResolvedValueOnce({});

  await expect(readStorage('scheme')).resolves.toBe(false);
  expect(get).toHaveBeenCalledWith('scheme');
  await expect(readStorage('missing')).resolves.toBeUndefined();
});

it('preserves a multi-key write and propagates storage failures', async () => {
  const failure = new Error('Storage unavailable');
  const items = { userPresetsFull: {}, userPresetsLimited: {} };
  get.mockRejectedValueOnce(failure);
  set.mockRejectedValueOnce(failure);
  remove.mockRejectedValueOnce(failure);

  await expect(readStorage('scheme')).rejects.toBe(failure);
  await expect(writeStorage(items)).rejects.toBe(failure);
  expect(set).toHaveBeenCalledTimes(1);
  expect(set).toHaveBeenCalledWith(items);
  await expect(removeStorage('scheme')).rejects.toBe(failure);
  expect(remove).toHaveBeenCalledWith('scheme');
});

it('notifies once for watched keys in local changes and removes the same listener', () => {
  const listener = vi.fn();
  const stop = watchStorage(['first', 'second'], listener);
  const [notify] = addListener.mock.lastCall ?? [];
  assert.isDefined(notify, 'Expected a storage change listener.');

  notify({ first: {} }, 'sync');
  notify({ other: {} }, 'local');
  expect(listener).not.toHaveBeenCalled();

  notify({ first: {}, second: {} }, 'local');
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  expect(removeListener).toHaveBeenCalledWith(notify);
});
