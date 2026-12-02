import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';
import wavefile from 'wavefile';

declare const chrome: typeof import('wxt/browser').browser;

const extensionPath = resolve('.output/chrome-mv3');
const origin = 'http://localhost:4173';
const mediaOrigin = 'http://localhost:4174';

const tone = (() => {
  const rate = 48_000;
  const wav = new wavefile.WaveFile();
  wav.fromScratch(1, rate, '16', Array.from({ length: 12 * rate }, (_, i) => Math.round(12_000 * Math.sin(2 * Math.PI * 440 * i / rate))));
  return Buffer.from(wav.toBuffer());
})();

interface Meter {
  rms: number;
  peakHz: number;
  time: number;
}

test('all browser builds contain the player, worklet, popup, and icon', async () => {
  for (const browser of ['chrome', 'firefox', 'safari']) {
    const root = resolve(`.output/${browser}-mv3`);
    const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage']);
    expect(manifest.web_accessible_resources[0].resources).toContain('effect-processors.js');
    await Promise.all(['player.js', 'effect-processors.js', 'neko.png', 'miku.png', 'fonts/sunnexo-45.otf', manifest.action.default_popup, manifest.icons['128']]
      .map((file) => access(resolve(root, file))));
  }
});

async function openMixer(page: Page, popupUrl: string) {
  const popup = await page.context().newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await expect(popup.locator('#status')).toContainText(/Bypassed|Live|Stream limits/);
  return popup;
}

async function session(run: (page: Page, popupUrl: string, tabId: number) => Promise<void>, opaque = false) {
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
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: extensionPath });
    const source = `${opaque ? mediaOrigin : origin}/tone.wav`;
    const tag = opaque ? 'video' : 'audio';
    await page.route(`${origin}/`, (route) => route.fulfill({
      contentType: 'text/html',
      headers: { 'content-security-policy': `default-src 'none'; media-src 'self' ${mediaOrigin}` },
      body: `<title>Test player</title><button>Play tone</button><${tag} preload="auto" src="${source}"></${tag}>`,
    }));
    await page.route(source, (route) => route.fulfill({ contentType: 'audio/wav', body: tone }));
    await page.goto(`${origin}/`);
    await page.evaluate(() => {
      const media = document.querySelector('audio,video');
      if (!(media instanceof HTMLMediaElement)) throw new Error('Missing test media.');
      media.playbackRate = 1.1;
      document.querySelector('button')?.addEventListener('click', () => { void media.play(); });
    });
    await page.getByRole('button', { name: 'Play tone' }).click();
    await expect.poll(() => page.locator('audio,video').evaluate((media: HTMLMediaElement) => media.currentTime)).toBeGreaterThan(0);

    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const target = targetInfos.find(({ url }) => url === `${origin}/`);
    if (!target) throw new Error('Chrome did not expose the media tab.');
    await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });

    const popupUrl = `chrome-extension://${id}/popup.html`;
    const popup = await openMixer(page, popupUrl);
    const tabId = await popup.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id);
    if (tabId === undefined) throw new Error('No active test tab.');
    await popup.close();
    await run(page, popupUrl, tabId);
  } finally {
    await context.close();
  }
}

test('nightcore and slowed presets work on opaque CDN media, and bypass restores the site rate', async () => {
  await session(async (page, popupUrl) => {
    const popup = await openMixer(page, popupUrl);
    const media = page.locator('video');
    const snapshot = () => media.evaluate((element: HTMLMediaElement) => ({
      speed: element.playbackRate,
      preservesPitch: element.preservesPitch,
    }));

    await expect.poll(() => popup.locator('img[src="/miku.png"]').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await popup.getByRole('combobox', { name: 'Preset' }).selectOption({ label: 'Nightcore' });
    await expect.poll(snapshot).toEqual({ speed: 1.26, preservesPitch: false });
    await expect(popup.locator('#status')).toHaveText('Live on this tab.');
    await popup.close();

    const reopened = await openMixer(page, popupUrl);
    const preset = reopened.getByRole('combobox', { name: 'Preset' });
    await expect(preset).toHaveValue('b:nightcore');
    await reopened.getByRole('button', { name: 'Next preset' }).click();
    await expect(preset).toHaveValue('b:slowed');
    await expect.poll(snapshot).toEqual({ speed: 0.84, preservesPitch: false });
    await expect(reopened.locator('#status')).toContainText('Stream limits pitch and reverb.');
    const power = reopened.getByRole('button', { name: 'Effects' });
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await power.press('Space');
    await expect.poll(snapshot).toEqual({ speed: 1.1, preservesPitch: true });
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    await expect(reopened.locator('#status')).toContainText('Bypassed');

    await reopened.getByRole('slider', { name: 'Pitch' }).press('ArrowRight');
    await reopened.getByRole('button', { name: 'Save as…' }).click();
    await reopened.getByRole('textbox', { name: 'Preset name' }).fill('Late night');
    await reopened.getByRole('button', { name: 'OK' }).click();
    await expect(preset).toHaveValue('m:Late night');
    await reopened.getByRole('slider', { name: 'Pitch' }).press('ArrowRight');
    await expect(preset).toHaveValue('m:Late night');
    await expect(preset.locator('option:checked')).toHaveText('Late night *');
    await reopened.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(preset.locator('option:checked')).toHaveText('Late night');
    // Polling must leave the list alone: rewriting options refreshes an open dropdown and can drop the user's pick.
    const listChanges = await preset.evaluate((select) => new Promise<number>((done) => {
      let count = 0;
      new MutationObserver((records) => { count += records.length; }).observe(select, { subtree: true, childList: true, characterData: true, attributes: true });
      setTimeout(() => done(count), 2000);
    }));
    expect(listChanges).toBe(0);
    await reopened.close();
    await expect((await openMixer(page, popupUrl)).getByRole('combobox', { name: 'Preset' })).toHaveValue('m:Late night');
  }, true);
});

test('independent pitch shifts a playing tone and wet reverb leaves a tail', async () => {
  await session(async (page, popupUrl, tabId) => {
    const popup = await openMixer(page, popupUrl);
    await popup.evaluate(async (id) => {
      await chrome.scripting.executeScript({
        target: { tabId: id },
        func: () => {
          let meter: AnalyserNode | undefined;
          const connect = AudioNode.prototype.connect;
          AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
            // Tone renders reverb impulses offline; only meter the live context.
            if (args[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
              if (!meter) {
                meter = this.context.createAnalyser();
                meter.fftSize = 8192;
                meter.smoothingTimeConstant = 0;
                Reflect.apply(connect, meter, [args[0]]);
              }
              args[0] = meter;
            }
            return Reflect.apply(connect, this, args);
          };
          Reflect.set(globalThis, Symbol.for('nightcorify.testMeter'), (): Meter | null => {
            if (!meter) return null;
            const spectrum = new Float32Array(meter.frequencyBinCount);
            meter.getFloatFrequencyData(spectrum);
            let peak = 0;
            for (let i = 1; i < spectrum.length; i++) if (spectrum[i]! > spectrum[peak]!) peak = i;
            const pcm = new Float32Array(meter.fftSize);
            meter.getFloatTimeDomainData(pcm);
            return {
              rms: Math.sqrt(pcm.reduce((sum, sample) => sum + sample ** 2, 0) / pcm.length),
              peakHz: peak * meter.context.sampleRate / meter.fftSize,
              time: meter.context.currentTime,
            };
          });
        },
      });
    }, tabId);
    const meter = () => popup.evaluate(async (id): Promise<Meter | null> => {
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId: id },
        func: (): Meter | null => Reflect.get(globalThis, Symbol.for('nightcorify.testMeter'))(),
      });
      return injection?.result ?? null;
    }, tabId);
    const expectPeak = (hz: number) => expect.poll(async () => {
      const sample = await meter();
      return sample && sample.rms > 0.02 ? Math.abs(sample.peakHz - hz) : Infinity;
    }).toBeLessThan(9);

    await popup.getByRole('combobox', { name: 'Preset' }).selectOption({ label: 'Slowed' });
    const pitch = popup.getByRole('slider', { name: 'Pitch' });
    for (let i = 0; i < 4; i++) await pitch.press('ArrowLeft');
    await expect(pitch).toHaveAttribute('aria-valuetext', '-7 st');
    await expect(popup.locator('#status')).toHaveText('Live on this tab.');
    await expectPeak(293.66);
    await expect(page.locator('audio')).toHaveJSProperty('playbackRate', 0.84);

    await pitch.press('End');
    await expect(pitch).toHaveAttribute('aria-valuetext', '+12 st');
    await expectPeak(880);

    await popup.getByRole('combobox', { name: 'Preset' }).selectOption({ label: 'Ultra slowed' });
    await popup.locator('summary', { hasText: 'Reverb' }).click();
    await popup.getByRole('slider', { name: 'Reverb mix' }).press('End');
    await expect(popup.getByRole('slider', { name: 'Reverb mix' })).toHaveAttribute('aria-valuetext', '100%');
    await popup.getByRole('slider', { name: 'Reverb decay' }).press('End');
    await expect(popup.locator('#reverb-summary')).toHaveText('100% · 8.0 s');
    await expect.poll(async () => (await meter())?.rms ?? 0).toBeGreaterThan(0.01);
    await page.locator('audio').evaluate((media: HTMLMediaElement) => media.pause());
    const start = (await meter())?.time ?? 0;
    await expect.poll(async () => (await meter())?.time ?? 0, { intervals: [20] }).toBeGreaterThan(start + 0.26);
    expect((await meter())?.rms).toBeGreaterThan(0.001);
    await expect.poll(async () => (await meter())?.rms ?? Infinity).toBeLessThan(0.0001);

    await popup.getByRole('combobox', { name: 'Preset' }).selectOption({ label: 'Nostalgic' });
    await page.getByRole('button', { name: 'Play tone' }).click();
    await expect(page.locator('audio')).toHaveJSProperty('playbackRate', 0.89);
    await expect(popup.locator('#status')).toHaveText('Live on this tab.');
    // Pitch follows the tape speed, and 440 Hz sits well under the muffle cutoff, so the tone survives.
    await expectPeak(440 * 0.89);

    // Lo-fi crushes the tone without moving its pitch, and its hiss stops with the player.
    await popup.getByRole('checkbox', { name: 'Lo-fi on' }).check();
    await expect(popup.locator('#lofi-summary')).toHaveText('8 bit · 11 kHz');
    await expect(popup.locator('#status')).toHaveText('Live on this tab.');
    await expectPeak(440 * 0.89);
    await page.locator('audio').evaluate((media: HTMLMediaElement) => media.pause());
    await expect.poll(async () => (await meter())?.rms ?? Infinity).toBeLessThan(0.0001);

    await popup.getByRole('button', { name: 'Effects' }).click();
    await page.getByRole('button', { name: 'Play tone' }).click();
    await expect(page.locator('audio')).toHaveJSProperty('playbackRate', 1.1);
    await expect.poll(async () => (await meter())?.rms ?? 0).toBeGreaterThan(0.02);
  });
});
