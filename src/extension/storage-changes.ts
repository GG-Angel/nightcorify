import { browser } from 'wxt/browser';

export function watchStorage(keys: readonly string[], listener: () => void) {
  const handle = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && keys.some((key) => Object.hasOwn(changes, key))) listener();
  };
  browser.storage.onChanged.addListener(handle);
  return () => browser.storage.onChanged.removeListener(handle);
}
