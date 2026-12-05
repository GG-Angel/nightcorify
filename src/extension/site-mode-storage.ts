import { browser } from 'wxt/browser';
import { mixMode, type Mode } from '@/domain/state';
import { warn } from '@/lib/log';

const limitedOriginPrefix = 'limitedOrigin:';

export function siteMode(origin: string) {
  const key = `${limitedOriginPrefix}${origin}`;
  return {
    async load(): Promise<Mode> {
      try {
        const stored = await browser.storage.local.get(key);
        if (stored[key] === true) return mixMode.limited;
      } catch (error) {
        warn('Could not load the site playback mode.', error);
      }
      return mixMode.full;
    },
    remember(mode: Mode) {
      const write =
        mode === mixMode.limited ? browser.storage.local.set({ [key]: true }) : browser.storage.local.remove(key);
      void write.catch((error: unknown) => warn('Could not remember the site playback mode.', error));
    },
  };
}
