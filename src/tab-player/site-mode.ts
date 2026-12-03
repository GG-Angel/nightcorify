import { browser } from 'wxt/browser';
import type { Mode } from '@/mix/state';
import { warn } from '@/utils/log';

export function siteMode(origin: string) {
  const key = `limitedOrigin:${origin}`;
  return {
    async load(): Promise<Mode> {
      try {
        const stored = await browser.storage.local.get(key);
        if (stored[key] === true) return 'limited';
      } catch (error) {
        warn('Could not load the site playback mode.', error);
      }
      return 'full';
    },
    remember(mode: Mode) {
      const write = mode === 'limited' ? browser.storage.local.set({ [key]: true }) : browser.storage.local.remove(key);
      void write.catch((error: unknown) => warn('Could not remember the site playback mode.', error));
    },
  };
}
