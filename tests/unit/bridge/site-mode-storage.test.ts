import { afterEach, expect, it, vi } from 'vitest';
import { siteMode } from '@/features/playback/tab/site-playback-mode-storage';

const { get, set, remove } = vi.hoisted(() => ({
  get: vi.fn<(key: string) => Promise<unknown>>(),
  set: vi.fn().mockResolvedValue(undefined),
  remove: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/extension/browser-local-storage', () => ({ readStorage: get, writeStorage: set, removeStorage: remove }));

afterEach(() => vi.restoreAllMocks());

it('persists limited mode only for the selected origin and clears it on full mode', async () => {
  const origin = 'https://example.test';
  const key = `limitedOrigin:${origin}`;
  const mode = siteMode(origin);
  get.mockResolvedValueOnce(true).mockResolvedValueOnce(undefined);

  mode.remember('limited');
  expect(set).toHaveBeenCalledWith({ [key]: true });
  await expect(mode.load()).resolves.toBe('limited');
  expect(get).toHaveBeenCalledWith(key);
  mode.remember('full');
  expect(remove).toHaveBeenCalledWith(key);
  await expect(mode.load()).resolves.toBe('full');
});

it('reports storage read failures and falls back to full mode', async () => {
  const error = new Error('Storage unavailable');
  get.mockRejectedValueOnce(error);
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});

  await expect(siteMode('https://example.test').load()).resolves.toBe('full');
  expect(warning).toHaveBeenCalledWith(expect.stringContaining('Could not load the site playback mode'), error);
});
