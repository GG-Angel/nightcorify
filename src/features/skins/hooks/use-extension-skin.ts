// This hook keeps the page's color scheme in sync with extension storage.

import { useEffect, useState } from 'react';
import { loadScheme, saveScheme, watchScheme } from '../skin-storage';
import { warn } from '@/lib/log';

const defaultScheme = '';
export const schemes = {
  [defaultScheme]: 'Cassette',
  'night-drive': 'Night drive',
  nightpunk: 'Nightpunk',
  ramune: 'Ramune',
} as const;
type Scheme = keyof typeof schemes;

function isScheme(value: unknown): value is Scheme {
  return typeof value === 'string' && Object.hasOwn(schemes, value);
}

export function useExtensionSkin() {
  const [scheme, setScheme] = useState<Scheme>(defaultScheme);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    function load() {
      void loadScheme().then(
        (stored) => {
          if (!active) return;
          setScheme(isScheme(stored) ? stored : defaultScheme);
          setReady(true);
        },
        (error: unknown) => {
          if (!active) return;
          warn('Could not load skin.', error);
          setReady(true);
        },
      );
    }
    load();
    const unwatch = watchScheme(load);
    return () => {
      active = false;
      unwatch();
    };
  }, []);

  useEffect(() => {
    if (scheme !== defaultScheme) document.documentElement.dataset.scheme = scheme;
    else delete document.documentElement.dataset.scheme;
  }, [scheme]);

  function choose(value: string) {
    if (!isScheme(value)) return;
    setScheme(value);
    void saveScheme(value).catch((error: unknown) => warn('Could not store skin.', error));
  }

  return { scheme, ready, choose };
}
