import { useEffect, useState } from 'react';
import { loadScheme, saveScheme } from '@/extension/scheme-storage';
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

export function useScheme() {
  const [scheme, setScheme] = useState<Scheme>(defaultScheme);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void loadScheme().then(
      (stored) => {
        if (!active) return;
        if (isScheme(stored)) setScheme(stored);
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
