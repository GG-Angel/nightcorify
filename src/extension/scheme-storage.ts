import { browser } from 'wxt/browser';

const storageKey = 'scheme';

export async function loadScheme(): Promise<unknown> {
  const stored = await browser.storage.local.get(storageKey);
  return stored[storageKey];
}

export function saveScheme(scheme: string) {
  return browser.storage.local.set({ [storageKey]: scheme });
}
