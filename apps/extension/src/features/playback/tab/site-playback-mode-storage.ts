// This module stores limited-mode flags by origin and uses full mode by default.

import { type Mode, mixMode } from '@nightcorify/formats/domain/player-state';
import { warn } from '@nightcorify/ui/lib/log';
import { readStorage, removeStorage, writeStorage } from '@/extension/browser-local-storage';

const limitedOriginPrefix = 'limitedOrigin:';

export function siteMode(origin: string) {
  const key = `${limitedOriginPrefix}${origin}`;
  return {
    async load(): Promise<Mode> {
      try {
        if ((await readStorage(key)) === true) {
          return mixMode.limited;
        }
      } catch (error) {
        warn('Could not load the site playback mode.', error);
      }
      return mixMode.full;
    },
    remember(mode: Mode): void {
      const write = mode === mixMode.limited ? writeStorage({ [key]: true }) : removeStorage(key);
      void write.catch((error: unknown) => warn('Could not remember the site playback mode.', error));
    },
  };
}
