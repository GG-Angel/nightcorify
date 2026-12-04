import { browser } from 'wxt/browser';
import { warn } from '@/lib/log';
import { getPopupElement } from '../shared/get-popup-element';

const schemeButtons = [...getPopupElement('schemes', HTMLFieldSetElement).querySelectorAll('button')];
const schemeStorageKey = 'scheme';

function applyScheme(scheme: string) {
  if (scheme) document.documentElement.dataset.scheme = scheme;
  else delete document.documentElement.dataset.scheme;
  for (const button of schemeButtons) button.setAttribute('aria-pressed', String(button.dataset.scheme === scheme));
}

export async function initSchemes() {
  const stored = await browser.storage.local.get(schemeStorageKey).catch(() => ({}) as Record<string, unknown>);
  for (const button of schemeButtons) {
    button.addEventListener('click', () => {
      const scheme = button.dataset.scheme ?? '';
      applyScheme(scheme);
      void browser.storage.local
        .set({ [schemeStorageKey]: scheme })
        .catch((error: unknown) => warn('Could not store skin.', error));
    });
  }
  const storedScheme = stored[schemeStorageKey];
  const isStoredSchemeOffered = schemeButtons.some((button) => button.dataset.scheme === storedScheme);
  applyScheme(isStoredSchemeOffered ? String(storedScheme) : '');
}
