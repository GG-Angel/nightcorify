import { resolve } from 'node:path';
import {
  test as playwright,
  chromium,
  expect,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightTestOptions,
  type PlaywrightWorkerArgs,
  type PlaywrightWorkerOptions,
  type TestType,
} from '@playwright/test';
import wavefile from 'wavefile';

declare const chrome: typeof import('wxt/browser').browser;

export const origin = 'http://localhost:4173';
const mediaOrigin = 'http://localhost:4174';
export const siteSpeed = 1.1;
export const toneHz = 440;

const tone = (() => {
  const rate = 48_000;
  const wav = new wavefile.WaveFile();
  wav.fromScratch(
    1,
    rate,
    '16',
    Array.from({ length: 12 * rate }, (_, i) => Math.round(12_000 * Math.sin((2 * Math.PI * toneHz * i) / rate))),
  );
  return Buffer.from(wav.toBuffer());
})();

export interface MediaTab {
  page: Page;
  popupUrl: string;
  tabId: number;
}

interface ExtensionFixtures {
  extensionTarget: 'chrome' | 'firefox';
  crossOriginMedia: boolean;
  allowWasm: boolean;
  mediaTab: MediaTab;
  popup: Page;
}

export type ExtensionTest<ExtraFixtures extends object = object> = TestType<
  PlaywrightTestArgs & PlaywrightTestOptions & ExtensionFixtures & ExtraFixtures,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions
>;

export const test: ExtensionTest = playwright.extend<ExtensionFixtures>({
  extensionTarget: ['chrome', { option: true }],
  crossOriginMedia: [false, { option: true }],
  allowWasm: [false, { option: true }],

  mediaTab: async ({ extensionTarget, crossOriginMedia, allowWasm }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chrome',
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--enable-unsafe-extension-debugging'],
    });
    try {
      const browser = context.browser();
      const [page] = context.pages();
      if (!browser || !page) throw new Error('Chrome did not create an extension test tab.');
      const cdp = await browser.newBrowserCDPSession();
      const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve(`.output/${extensionTarget}-mv3`) });
      const source = `${crossOriginMedia ? mediaOrigin : origin}/tone.wav`;
      const tag = crossOriginMedia ? 'video' : 'audio';
      await page.route(`${origin}/`, (route) =>
        route.fulfill({
          contentType: 'text/html',
          headers: {
            'content-security-policy': `default-src 'none'; media-src 'self' ${mediaOrigin}${allowWasm ? "; script-src 'wasm-unsafe-eval'" : ''}`,
          },
          body: `<title>Test player</title><button>Play tone</button><${tag} preload="auto" src="${source}"></${tag}>`,
        }),
      );
      await page.route(`${origin}/tone.wav`, (route) => route.fulfill({ contentType: 'audio/wav', body: tone }));
      await page.route(`${mediaOrigin}/tone.wav`, (route) => route.fulfill({ contentType: 'audio/wav', body: tone }));
      await page.goto(`${origin}/`);
      await page.evaluate((speed) => {
        const media = document.querySelector('audio,video');
        if (!(media instanceof HTMLMediaElement)) throw new Error('Missing test media.');
        media.playbackRate = speed;
        document.querySelector('button')?.addEventListener('click', () => {
          void media.play();
        });
      }, siteSpeed);
      await page.getByRole('button', { name: 'Play tone' }).click();
      await expect
        .poll(() => page.locator('audio,video').evaluate((media: HTMLMediaElement) => media.currentTime))
        .toBeGreaterThan(0);

      const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      const target = targetInfos.find(({ url }) => url === `${origin}/`);
      if (!target) throw new Error('Chrome did not expose the media tab.');
      await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });

      const popupUrl = `chrome-extension://${id}/popup.html`;
      const popup = await openPopup({ page, popupUrl });
      const tabId = await popup.evaluate(
        async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id,
      );
      if (tabId === undefined) throw new Error('No active test tab.');
      await popup.close();
      await use({ page, popupUrl, tabId });
    } finally {
      await context.close();
    }
  },

  popup: async ({ mediaTab }, use) => {
    await use(await openPopup(mediaTab));
  },
});

async function openPopup({ page, popupUrl }: Pick<MediaTab, 'page' | 'popupUrl'>) {
  const popup = await page.context().newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await expect(popup.locator('#status')).toHaveAttribute('data-player-mode', /^(full|limited)$/);
  return popup;
}

export async function reopenPopup(popup: Page, mediaTab: MediaTab): Promise<Page> {
  await popup.close();
  return openPopup(mediaTab);
}

export const playerState = ({ page }: MediaTab): Promise<{ speed: number; preservesPitch: boolean }> =>
  page.locator('audio,video').evaluate((media: HTMLMediaElement) => ({
    speed: media.playbackRate,
    preservesPitch: media.preservesPitch,
  }));
