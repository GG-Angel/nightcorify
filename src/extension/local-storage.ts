import { browser } from 'wxt/browser';

export async function readStorage(key: string): Promise<unknown> {
  const items = await browser.storage.local.get(key);
  return items[key];
}

export function writeStorage(items: Record<string, unknown>) {
  return browser.storage.local.set(items);
}

export function removeStorage(key: string) {
  return browser.storage.local.remove(key);
}

export function watchStorage(keys: readonly string[], listener: () => void) {
  const handle = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && keys.some((key) => Object.hasOwn(changes, key))) listener();
  };
  browser.storage.onChanged.addListener(handle);
  return () => browser.storage.onChanged.removeListener(handle);
}
