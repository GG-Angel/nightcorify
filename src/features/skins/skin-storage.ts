import { readStorage, watchStorage, writeStorage } from '@/extension/browser-local-storage';

const storageKey = 'scheme';

export function loadScheme() {
  return readStorage(storageKey);
}

export function saveScheme(scheme: string) {
  return writeStorage({ [storageKey]: scheme });
}

export function watchScheme(listener: () => void) {
  return watchStorage([storageKey], listener);
}
