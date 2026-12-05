import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { warn } from '@/lib/log';

const storageKey = 'scheme';
export const schemes = {
  '': 'Cassette',
  'night-drive': 'Night drive',
  nightpunk: 'Nightpunk',
  ramune: 'Ramune',
} as const;
type Scheme = keyof typeof schemes;

function isScheme(value: unknown): value is Scheme {
  return typeof value === 'string' && Object.hasOwn(schemes, value);
}

export function useScheme() {
  const [scheme, setScheme] = useState<Scheme>('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void browser.storage.local.get(storageKey).then(
      (stored) => {
        if (!active) return;
        if (isScheme(stored[storageKey])) setScheme(stored[storageKey]);
        setReady(true);
      },
      (error: unknown) => {
        if (!active) return;
        warn('Could not load skin.', error);
        setReady(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (scheme) document.documentElement.dataset.scheme = scheme;
    else delete document.documentElement.dataset.scheme;
  }, [scheme]);

  function choose(value: string) {
    if (!isScheme(value)) return;
    setScheme(value);
    void browser.storage.local
      .set({ [storageKey]: value })
      .catch((error: unknown) => warn('Could not store skin.', error));
  }

  return { scheme, ready, choose };
}
