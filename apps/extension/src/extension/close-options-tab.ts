import { browser } from 'wxt/browser';

export async function closeOptionsTab(): Promise<void> {
  const tab = await browser.tabs.getCurrent();
  if (tab?.id === undefined) {
    throw new Error('Settings are not open in a tab.');
  }

  await browser.tabs.remove(tab.id);
}
