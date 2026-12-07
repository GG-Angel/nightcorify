import { browser } from 'wxt/browser';
import { watchStorage } from './storage-changes';

const storageKey = 'scheme';

export async function loadScheme(): Promise<unknown> {
  const stored = await browser.storage.local.get(storageKey);
  return stored[storageKey];
}

export function saveScheme(scheme: string) {
  return browser.storage.local.set({ [storageKey]: scheme });
}

export function watchScheme(listener: () => void) {
  return watchStorage([storageKey], listener);
}
