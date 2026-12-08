import { readStorage, watchStorage, writeStorage } from '@/extension/browser-local-storage';

const storageKey = 'scheme';

export function loadScheme(): Promise<unknown> {
  return readStorage(storageKey);
}

export function saveScheme(scheme: string): Promise<void> {
  return writeStorage({ [storageKey]: scheme });
}

export function watchScheme(listener: () => void): () => void {
  return watchStorage([storageKey], listener);
}
