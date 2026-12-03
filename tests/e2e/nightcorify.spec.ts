import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test as base, chromium, expect, type Page } from '@playwright/test';
import wavefile from 'wavefile';

declare const chrome: typeof import('wxt/browser').browser;

const extensionPath = resolve('.output/chrome-mv3');
const origin = 'http://localhost:4173';
const mediaOrigin = 'http://localhost:4174';
const siteMemoryKey = `limitedOrigin:${origin}`;
const siteSpeed = 1.1;
const toneHz = 440;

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

interface MeterReading {
  rms: number;
  peakHz: number;
  time: number;
}

interface MediaTab {
  page: Page;
  popupUrl: string;
  tabId: number;
}

interface Meter {
  read: () => Promise<MeterReading | null>;
  expectPeak: (hz: number) => Promise<void>;
  startTracking: () => Promise<void>;
  stopTracking: () => Promise<{ gapMs: number; step: number }>;
}

const test = base.extend<{
  crossOriginMedia: boolean;
  mediaTab: MediaTab;
  popup: Page;
  meter: Meter;
}>({
  crossOriginMedia: [false, { option: true }],

  mediaTab: async ({ crossOriginMedia }, use) => {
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
      const source = `${crossOriginMedia ? mediaOrigin : origin}/tone.wav`;
      const tag = crossOriginMedia ? 'video' : 'audio';
      await page.route(`${origin}/`, (route) =>
        route.fulfill({
          contentType: 'text/html',
          headers: {
            'content-security-policy': `default-src 'none'; media-src 'self' ${mediaOrigin}`,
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

  meter: async ({ mediaTab, popup }, use) => {
    await popup.evaluate(async (id) => {
      await chrome.scripting.executeScript({
        target: { tabId: id },
        func: () => {
          let analyser: AnalyserNode | undefined;
          const connect = AudioNode.prototype.connect;
          AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
            if (this instanceof AudioWorkletNode && this.parameters.has('pitchSemitones')) {
              Reflect.set(globalThis, Symbol.for('nightcorify.testPitchNode'), this);
            }
            if (args[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
              if (!analyser) {
                analyser = this.context.createAnalyser();
                analyser.fftSize = 8192;
                analyser.smoothingTimeConstant = 0;
                Reflect.apply(connect, analyser, [args[0]]);
              }
              args[0] = analyser;
            }
            return Reflect.apply(connect, this, args);
          };
          Reflect.set(globalThis, Symbol.for('nightcorify.testMeter'), (): MeterReading | null => {
            if (!analyser) return null;
            const spectrum = new Float32Array(analyser.frequencyBinCount);
            analyser.getFloatFrequencyData(spectrum);
            let peak = 0;
            for (let i = 1; i < spectrum.length; i++) if (spectrum[i]! > spectrum[peak]!) peak = i;
            const pcm = new Float32Array(analyser.fftSize);
            analyser.getFloatTimeDomainData(pcm);
            return {
              rms: Math.sqrt(pcm.reduce((sum, sample) => sum + sample ** 2, 0) / pcm.length),
              peakHz: (peak * analyser.context.sampleRate) / analyser.fftSize,
              time: analyser.context.currentTime,
            };
          });
          let timer: ReturnType<typeof setInterval>;
          let gapMs = 0;
          let step = 0;
          Reflect.set(globalThis, Symbol.for('nightcorify.testTransitions'), (start: boolean) => {
            if (!start) {
              clearInterval(timer);
              return { gapMs, step };
            }
            if (!analyser) throw new Error('No audio to track.');
            gapMs = 0;
            step = 0;
            const node = analyser;
            const pcm = new Float32Array(node.fftSize);
            const startedAt = node.context.currentTime;
            timer = setInterval(() => {
              node.getFloatTimeDomainData(pcm);
              let silent = 0;
              const from = pcm.length - Math.floor((node.context.currentTime - startedAt) * node.context.sampleRate);
              for (let i = Math.max(1, from); i < pcm.length; i++) {
                silent = Math.abs(pcm[i]!) < 0.001 ? silent + 1 : 0;
                gapMs = Math.max(gapMs, (silent * 1000) / node.context.sampleRate);
                step = Math.max(step, Math.abs(pcm[i]! - pcm[i - 1]!));
              }
            }, 25);
            return { gapMs, step };
          });
        },
      });
    }, mediaTab.tabId);
    const read = () =>
      popup.evaluate(async (id): Promise<MeterReading | null> => {
        const [injection] = await chrome.scripting.executeScript({
          target: { tabId: id },
          func: (): MeterReading | null => Reflect.get(globalThis, Symbol.for('nightcorify.testMeter'))(),
        });
        return injection?.result ?? null;
      }, mediaTab.tabId);
    const expectPeak = (hz: number) =>
      expect
        .poll(async () => {
          const reading = await read();
          return reading && reading.rms > 0.02 ? Math.abs(reading.peakHz - hz) : Infinity;
        })
        .toBeLessThan(9);
    const track = (start: boolean) =>
      popup.evaluate(
        async ({ id, start }): Promise<{ gapMs: number; step: number }> => {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId: id },
            func: (start: boolean) => Reflect.get(globalThis, Symbol.for('nightcorify.testTransitions'))(start),
            args: [start],
          });
          if (!injection?.result) throw new Error('No transition measurements.');
          return injection.result;
        },
        { id: mediaTab.tabId, start },
      );
    await use({
      read,
      expectPeak,
      startTracking: async () => {
        await track(true);
      },
      stopTracking: () => track(false),
    });
  },
});

async function openPopup({ page, popupUrl }: Pick<MediaTab, 'page' | 'popupUrl'>) {
  const popup = await page.context().newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await expect(popup.locator('#status')).toContainText(/Bypassed|Live|Limited controls|Independent pitch unavailable/);
  return popup;
}

async function reopenPopup(popup: Page, mediaTab: MediaTab) {
  await popup.close();
  return openPopup(mediaTab);
}

const presetPicker = (popup: Page) => popup.getByRole('combobox', { name: 'Preset' });
const pickPreset = (popup: Page, label: string) => presetPicker(popup).selectOption({ label });
const pitchMethod = (popup: Page) => popup.getByRole('combobox', { name: 'Pitch method' });
async function useIndependentPitch(popup: Page) {
  await pitchMethod(popup).selectOption('independent');
  await expect(popup.getByRole('slider', { name: 'Pitch' })).toBeVisible();
}
const status = (popup: Page) => popup.locator('#status');
const playerState = ({ page }: MediaTab) =>
  page.locator('audio,video').evaluate((media: HTMLMediaElement) => ({
    speed: media.playbackRate,
    preservesPitch: media.preservesPitch,
  }));
const pause = ({ page }: MediaTab) => page.locator('audio,video').evaluate((media: HTMLMediaElement) => media.pause());
const unitOrder = (popup: Page) => popup.locator('#chain > div').evaluateAll((units) => units.map((unit) => unit.id));

async function saveAsPreset(popup: Page, name: string) {
  await popup.getByRole('button', { name: 'Menu' }).click();
  await popup.getByRole('button', { name: 'Save as…' }).click();
  await popup.getByRole('textbox', { name: 'Preset name' }).fill(name);
  await popup.getByRole('button', { name: 'OK' }).click();
  await expect(presetPicker(popup)).toHaveValue(`m:${name}`);
}

for (const browser of ['chrome', 'firefox', 'safari']) {
  test(`the ${browser} build contains the player, worklet, popup, and icon`, async () => {
    const root = resolve(`.output/${browser}-mv3`);
    const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'storage']);
    expect(manifest.web_accessible_resources[0].resources).toContain('effect-processors.js');
    await Promise.all(
      [
        'player.js',
        'effect-processors.js',
        'neko.png',
        'miku.png',
        'fonts/sunnexo-45.otf',
        manifest.action.default_popup,
        manifest.icons['128'],
      ].map((file) => access(resolve(root, file))),
    );
  });
}

test.describe('popup controls', () => {
  test('the popup loads its skin art', async ({ popup }) => {
    await expect
      .poll(() => popup.locator('img[src="/miku.png"]').evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('a fresh popup starts on Nightcore', async ({ popup }) => {
    await expect(presetPicker(popup)).toHaveValue('b:nightcore');
  });

  test('the Nightcore preset speeds up the player with its pitch', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.26, preservesPitch: false });
    await expect(status(popup)).toHaveText('Live on this tab.');
  });

  test('a reopened popup shows the preset the tab is playing', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    await expect(presetPicker(await reopenPopup(popup, mediaTab))).toHaveValue('b:nightcore');
  });

  test('full presets restore their saved Preserve pitch setting', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nostalgic');
    const preserve = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    await preserve.check();
    await saveAsPreset(popup, 'Original pitch');
    await preserve.uncheck();
    await expect(presetPicker(popup).locator('option:checked')).toHaveText('Original pitch *');
    await pickPreset(popup, 'Nightcore');
    const reopened = await reopenPopup(popup, mediaTab);
    await useIndependentPitch(reopened);
    await pickPreset(reopened, 'Original pitch');
    await expect(reopened.getByRole('slider', { name: 'Pitch' })).toBeVisible();
    await pitchMethod(reopened).selectOption('speed-linked');
    const reopenedPreserve = reopened.getByRole('checkbox', { name: 'Preserve pitch' });
    await expect(reopenedPreserve).toBeChecked();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.89, preservesPitch: true });
    await reopened.getByRole('button', { name: 'Menu' }).click();
    await reopened.getByRole('button', { name: 'Init settings' }).click();
    await expect(reopenedPreserve).not.toBeChecked();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1, preservesPitch: false });
  });

  test('Init starts a new patch: speed, pitch, and every effect reset, and Save needs a name', async ({ popup }) => {
    await pickPreset(popup, 'Nostalgic');
    await useIndependentPitch(popup);
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Init settings' }).click();
    await expect(popup.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', '1.00x');
    await expect(popup.getByRole('slider', { name: 'Pitch' })).toHaveAttribute('aria-valuetext', '0 st');
    for (const effect of ['tape', 'delay', 'reverb'])
      await expect(popup.locator(`#${effect}-summary`)).toHaveText('off');
    await expect.poll(() => unitOrder(popup)).toEqual(['tape-unit', 'delay-unit', 'reverb-unit']);
    await expect(presetPicker(popup)).toHaveValue('init');
    await expect(popup.locator('#preset-label')).toHaveText('Init');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await expect(popup.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await popup.keyboard.press('Escape');
    await popup.getByRole('slider', { name: 'Pitch' }).press('ArrowRight');
    await expect(presetPicker(popup)).toHaveValue('');
  });

  test('the next preset button flips to the following preset', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.getByRole('button', { name: 'Next preset' }).click();
    await expect(presetPicker(popup)).toHaveValue('b:hyper nightcore');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.5, preservesPitch: false });
  });

  test('the power button restores the site speed and pitch', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    const power = popup.getByRole('button', { name: 'Effects' });
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await power.press('Space');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: siteSpeed, preservesPitch: true });
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    await expect(status(popup)).toContainText('Bypassed');
  });

  test('switching media restores the previous element before applying the mix to the next', async ({
    mediaTab,
    popup,
  }) => {
    const first = mediaTab.page.locator('audio').first();
    await pickPreset(popup, 'Nightcore');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.26, preservesPitch: false });

    await first.evaluate(async (media: HTMLAudioElement) => {
      const next = document.createElement('audio');
      next.src = media.currentSrc;
      next.playbackRate = 0.9;
      document.body.append(next);
      await next.play();
      media.pause();
    });

    const playbackOf = (video: ReturnType<Page['locator']>) =>
      video.evaluate((media: HTMLVideoElement) => ({
        speed: media.playbackRate,
        preservesPitch: media.preservesPitch,
      }));
    const second = mediaTab.page.locator('audio').nth(1);
    await expect.poll(() => playbackOf(second)).toEqual({ speed: 1.26, preservesPitch: false });
    await expect.poll(() => playbackOf(first)).toEqual({ speed: siteSpeed, preservesPitch: true });

    await popup.getByRole('button', { name: 'Effects' }).press('Space');
    await expect.poll(() => playbackOf(second)).toEqual({ speed: 0.9, preservesPitch: true });
  });

  test('effect rows summarize their key values', async ({ popup }) => {
    await popup.locator('summary', { hasText: 'Reverb' }).click();
    await popup.getByRole('slider', { name: 'Reverb mix' }).press('End');
    await popup.getByRole('slider', { name: 'Reverb decay' }).press('End');
    await expect(popup.locator('#reverb-summary')).toHaveText('100% · 8.0 s');
    await popup.getByRole('checkbox', { name: 'Delay on' }).check();
    await expect(popup.locator('#delay-summary')).toHaveText('30% · 300 ms');
    await popup.getByRole('checkbox', { name: 'Tape on' }).check();
    await expect(popup.locator('#tape-summary')).toHaveText('10.7 kHz · 30%');
  });

  test('the tape tone slider moves in octaves', async ({ popup }) => {
    await popup.locator('summary', { hasText: 'Tape' }).click();
    const tone = popup.getByRole('slider', { name: 'Tape tone' });
    await tone.fill('1');
    await expect(tone).toHaveAttribute('aria-valuetext', '5.0 kHz');
    await tone.fill('2');
    await expect(tone).toHaveAttribute('aria-valuetext', '10.0 kHz');
    await tone.press('End');
    await expect(popup.locator('#tape-summary')).toHaveText('off');
    await popup.locator('summary', { hasText: 'Delay' }).click();
    const feedback = popup.getByRole('slider', { name: 'Delay feedback' });
    await feedback.press('End');
    await expect(feedback).toHaveAttribute('aria-valuetext', '90%');
  });

  test('Save as keeps the mix as a user preset', async ({ mediaTab, popup }) => {
    await popup.getByRole('slider', { name: 'Speed' }).press('ArrowRight');
    await saveAsPreset(popup, 'Late night');
    await expect(presetPicker(await reopenPopup(popup, mediaTab))).toHaveValue('m:Late night');
  });

  test('editing a user preset marks it unsaved until Save', async ({ popup }) => {
    await saveAsPreset(popup, 'Late night');
    const pitch = popup.getByRole('slider', { name: 'Speed' });
    const selected = presetPicker(popup).locator('option:checked');
    await pitch.press('ArrowRight');
    await expect(presetPicker(popup)).toHaveValue('m:Late night');
    await expect(selected).toHaveText('Late night *');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(selected).toHaveText('Late night');
    await pitch.press('ArrowRight');
    await expect(selected).toHaveText('Late night *');
    await popup.keyboard.press('ControlOrMeta+S');
    await expect(selected).toHaveText('Late night');
  });

  test('deleting the active preset removes the saved entry but keeps the mix', async ({ mediaTab, popup }) => {
    const pitch = popup.getByRole('slider', { name: 'Speed' });
    await pitch.press('ArrowRight');
    const editedPitch = await pitch.getAttribute('aria-valuetext');
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expect(presetPicker(popup)).toHaveValue('');
    expect(await pitch.getAttribute('aria-valuetext')).toBe(editedPitch);

    const reopened = await reopenPopup(popup, mediaTab);
    await expect(presetPicker(reopened).locator('option[value="m:Late night"]')).toHaveCount(0);
  });

  test('polling the tab leaves the preset list alone', async ({ popup }) => {
    await saveAsPreset(popup, 'Late night');
    const listChanges = await presetPicker(popup).evaluate(
      (select) =>
        new Promise<number>((done) => {
          let count = 0;
          new MutationObserver((records) => {
            count += records.length;
          }).observe(select, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
          });
          setTimeout(() => done(count), 2000);
        }),
    );
    expect(listChanges).toBe(0);
  });
});

test.describe('limited controls', () => {
  test.use({ crossOriginMedia: true });

  test('limited presets set native pitch and the toggle shows the resulting pitch', async ({ mediaTab, popup }) => {
    const preservePitch = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const result = popup.locator('#resulting-pitch');
    await expect(status(popup)).toHaveText('Limited controls');
    await expect(popup.getByText('Independent pitch and effects are not available for this site.')).toBeVisible();
    await expect(popup.getByRole('slider', { name: 'Pitch' })).toBeHidden();
    await expect(popup.getByRole('heading', { name: 'Effects chain' })).toBeHidden();
    await expect(presetPicker(popup).locator('optgroup[label="Built-in"] option')).toHaveText([
      'Sped up',
      'Nightcore',
      'Hyper nightcore',
      'Slowed',
      'Ultra slowed',
    ]);
    await expect(presetPicker(popup)).toHaveValue('');
    await expect(speed).toHaveAttribute('aria-valuetext', '1.00x');
    await expect(preservePitch).not.toBeChecked();

    await pickPreset(popup, 'Ultra slowed');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.7, preservesPitch: false });
    await expect(result).toHaveText('-6.2 st');
    await speed.fill('1.67');
    await expect(result).toHaveText('+8.9 st');
    await preservePitch.check();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.67, preservesPitch: true });
    await expect(result).toHaveText('0 st');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Init settings' }).click();
    await expect(presetPicker(popup)).toHaveValue('');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1, preservesPitch: false });
  });

  test('switching streams restores each mode and keeps same-name presets separate', async ({ mediaTab, popup }) => {
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const video = mediaTab.page.locator('video');
    await pickPreset(popup, 'Hyper nightcore');
    await speed.fill('1.67');
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('checkbox', { name: 'Preserve pitch' }).check();
    await expect(presetPicker(popup).locator('option:checked')).toHaveText('Late night *');
    await popup.keyboard.press('ControlOrMeta+S');
    await expect(presetPicker(popup).locator('option:checked')).toHaveText('Late night');

    await video.evaluate(async (media: HTMLMediaElement, src) => {
      const audio = document.createElement('audio');
      audio.src = src;
      document.body.append(audio);
      await audio.play();
      media.pause();
    }, `${origin}/tone.wav`);
    const audio = mediaTab.page.locator('audio');
    const pitch = popup.getByRole('slider', { name: 'Pitch' });
    await useIndependentPitch(popup);
    await expect(speed).toHaveAttribute('aria-valuetext', '1.26x');
    await expect(presetPicker(popup).locator('option[value="m:Late night"]')).toHaveCount(0);
    await pitch.fill('5');
    await saveAsPreset(popup, 'Late night');

    await video.evaluate((media: HTMLMediaElement) => media.play());
    await audio.evaluate((media: HTMLMediaElement) => media.pause());
    await expect(status(popup)).toHaveText('Limited controls');
    await expect(speed).toHaveAttribute('aria-valuetext', '1.67x');
    await expect(popup.getByRole('checkbox', { name: 'Preserve pitch' })).toBeChecked();
    await expect(presetPicker(popup)).toHaveValue('m:Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expect(presetPicker(popup).locator('option[value="m:Late night"]')).toHaveCount(0);

    await audio.evaluate((media: HTMLMediaElement) => media.play());
    await video.evaluate((media: HTMLMediaElement) => media.pause());
    await expect(pitch).toBeVisible();
    await expect(pitch).toHaveAttribute('aria-valuetext', '+5 st');
    await expect(presetPicker(popup)).toHaveValue('m:Late night');

    await audio.evaluate((media: HTMLMediaElement) => media.pause());
    await popup.getByRole('button', { name: 'Effects' }).press('Space');
    await expect(status(popup)).toContainText('Bypassed');
    await expect(pitch).toBeHidden();
  });

  test('remembers limited controls before playback and clears them for processable media', async ({
    mediaTab,
    popup,
  }) => {
    const { page } = mediaTab;
    const blank = `${origin}/before-play`;
    const memory = (extensionPage: Page) =>
      extensionPage.evaluate(async (key) => (await chrome.storage.local.get(key))[key], siteMemoryKey);
    await expect.poll(() => memory(popup)).toBe(true);
    await page.route(blank, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>No media yet</title>' }),
    );
    await page.goto(blank);
    const remembered = await reopenPopup(popup, mediaTab);
    await expect(status(remembered)).toHaveText('Limited controls');
    await pickPreset(remembered, 'Slowed');
    await expect(remembered.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', '0.84x');
    await expect(remembered.getByRole('checkbox', { name: 'Preserve pitch' })).not.toBeChecked();

    await page.evaluate((src) => {
      const audio = document.createElement('audio');
      audio.src = src;
      audio.preload = 'auto';
      document.body.append(audio);
    }, `${origin}/tone.wav`);
    await expect(remembered.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', '1.26x');
    await expect.poll(() => memory(remembered)).toBeUndefined();
    await page.goto(blank);
    const cleared = await reopenPopup(remembered, mediaTab);
    await expect(cleared.getByRole('checkbox', { name: 'Preserve pitch' })).not.toBeChecked();
    await expect(status(cleared)).toContainText('Bypassed');
  });
});

test.describe('effect chain order', () => {
  test('the chain starts in signal order: tape, delay, reverb', async ({ popup }) => {
    await expect.poll(() => unitOrder(popup)).toEqual(['tape-unit', 'delay-unit', 'reverb-unit']);
  });

  test('arrow keys move a unit and keep focus on its grip', async ({ popup }) => {
    const moveReverb = popup.getByRole('button', { name: 'Move Reverb' });
    await moveReverb.press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(['tape-unit', 'reverb-unit', 'delay-unit']);
    await expect(moveReverb).toBeFocused();
  });

  test('dragging a grip moves its unit', async ({ popup }) => {
    await popup
      .getByRole('button', { name: 'Move Tape' })
      .dragTo(popup.locator('#delay-unit'), { targetPosition: { x: 40, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(['delay-unit', 'tape-unit', 'reverb-unit']);
  });

  test("dragging a unit's row moves it", async ({ popup }) => {
    await popup.locator('#tape-header').dragTo(popup.locator('#delay-unit'), { targetPosition: { x: 120, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(['delay-unit', 'tape-unit', 'reverb-unit']);
  });

  test("a short drag on a unit's row doesn't fold it open", async ({ popup }) => {
    const box = await popup.locator('#tape-header').boundingBox();
    if (!box) throw new Error('Missing tape header.');
    await popup.mouse.move(box.x + box.width / 2, box.y + 4);
    await popup.mouse.down();
    await popup.mouse.move(box.x + box.width / 2, box.y + 12);
    await popup.mouse.up();
    await expect(popup.locator('#tape-unit details')).not.toHaveAttribute('open');
  });

  test("clicking a unit's row still folds it open", async ({ popup }) => {
    await popup.locator('#tape-header').click();
    await expect(popup.locator('#tape-unit details')).toHaveAttribute('open');
    expect(await unitOrder(popup)).toEqual(['tape-unit', 'delay-unit', 'reverb-unit']);
  });

  test('reordering animates the units that move', async ({ popup }) => {
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    expect(await popup.locator('#delay-unit').evaluate((unit) => unit.getAnimations().length)).toBeGreaterThan(0);
  });

  test('a reordered chain no longer matches its preset', async ({ popup }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await expect(presetPicker(popup)).toHaveValue('');
  });

  test('the tab keeps the chain order when the popup reopens', async ({ mediaTab, popup }) => {
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(['tape-unit', 'reverb-unit', 'delay-unit']);
    const reopened = await reopenPopup(popup, mediaTab);
    await expect.poll(() => unitOrder(reopened)).toEqual(['tape-unit', 'reverb-unit', 'delay-unit']);
  });
});

test.describe('audio', () => {
  test('switching presets keeps the playing tone free of pops and gaps', async ({ popup, meter }) => {
    await pickPreset(popup, 'Slowed');
    await useIndependentPitch(popup);
    await meter.expectPeak(toneHz * 2 ** (-3 / 12));
    for (const [preset, hz] of [
      ['Ultra slowed', toneHz * 2 ** (-6 / 12)],
      ['Daycore', toneHz * 2 ** (-4 / 12)],
      ['Nostalgic', toneHz * 2 ** (-2 / 12)],
      ['Nightcore', toneHz * 2 ** (4 / 12)],
    ] as const) {
      await meter.startTracking();
      await pickPreset(popup, preset);
      await meter.expectPeak(hz);
      const { gapMs, step } = await meter.stopTracking();
      expect.soft(gapMs, `${preset} gap (ms)`).toBeLessThan(20);
      expect.soft(step, `${preset} sample jump`).toBeLessThan(0.18);
    }

    await meter.startTracking();
    for (const preset of ['Slowed', 'Nightcore', 'Daycore', 'Hyper nightcore', 'Ultra slowed']) {
      await pickPreset(popup, preset);
    }
    await meter.expectPeak(toneHz * 2 ** (-6 / 12));
    const { gapMs, step } = await meter.stopTracking();
    expect.soft(gapMs, 'rapid switches gap (ms)').toBeLessThan(20);
    expect.soft(step, 'rapid switches sample jump').toBeLessThan(0.18);
  });

  test('independent pitch shifts the tone down at the preset speed', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Slowed');
    await useIndependentPitch(popup);
    const pitch = popup.getByRole('slider', { name: 'Pitch' });
    for (let i = 0; i < 4; i++) await pitch.press('ArrowLeft');
    await expect(pitch).toHaveAttribute('aria-valuetext', '-7 st');
    await expect(status(popup)).toHaveText('Live on this tab.');
    await meter.expectPeak(293.66);
    await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', 0.84);
  });

  test('independent pitch shifts the tone up a full octave', async ({ popup, meter }) => {
    await pickPreset(popup, 'Slowed');
    await useIndependentPitch(popup);
    const pitch = popup.getByRole('slider', { name: 'Pitch' });
    await pitch.press('End');
    await expect(pitch).toHaveAttribute('aria-valuetext', '+12 st');
    await meter.expectPeak(880);
  });

  test('fresh enable keeps Preserve pitch when independent pitch fails', async ({ mediaTab, popup, meter }) => {
    await popup.evaluate(async (tabId) => {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          AudioWorklet.prototype.addModule = () => Promise.reject(new Error('Test pitch worklet load failure.'));
        },
      });
    }, mediaTab.tabId);

    const preservePitch = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    await expect(preservePitch).not.toBeChecked();
    await expect(pitchMethod(popup)).toBeHidden();
    await popup.getByRole('button', { name: 'Effects' }).click();
    await expect(status(popup)).toContainText('Independent pitch unavailable.');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.26, preservesPitch: false });
    await expect(preservePitch).not.toBeChecked();
    await expect(pitchMethod(popup)).toBeHidden();

    await pickPreset(popup, 'Nostalgic');
    await expect(status(popup)).toContainText('Independent pitch unavailable.');
    await expect(popup.getByRole('slider', { name: 'Pitch' })).toBeHidden();
    await expect(popup.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
    await expect(preservePitch).toBeVisible();
    await expect(preservePitch).not.toBeChecked();
    await meter.expectPeak(toneHz * 0.89);

    await preservePitch.check();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.89, preservesPitch: true });
    await expect(popup.locator('#resulting-pitch')).toHaveText('0 st');
    await meter.expectPeak(toneHz);
    await expect(presetPicker(popup)).toHaveValue('');

    const reopened = await reopenPopup(popup, mediaTab);
    const reopenedToggle = reopened.getByRole('checkbox', { name: 'Preserve pitch' });
    await expect(reopenedToggle).toBeChecked();
    await pickPreset(reopened, 'Nightcore');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.26, preservesPitch: false });
    await expect(reopenedToggle).not.toBeChecked();
    await expect(reopened.locator('#resulting-pitch')).toHaveText('+4 st');
  });

  test('offers both pitch methods without moving the playback controls', async ({ mediaTab, popup, meter }) => {
    const preserve = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const positions = async () =>
      (await Promise.all([speed.boundingBox(), preserve.boundingBox()])).map((box) => box?.y);
    await popup.setViewportSize({ width: 360, height: 640 });
    await expect(preserve).not.toBeChecked();
    await expect(pitchMethod(popup)).toBeHidden();
    const before = await positions();
    await popup.getByRole('button', { name: 'Effects' }).click();
    await expect(pitchMethod(popup)).toHaveValue('speed-linked');
    await expect(pitchMethod(popup)).toBeVisible();
    expect(await positions()).toEqual(before);
    await expect(popup.getByRole('slider', { name: 'Pitch' })).toBeHidden();

    await pickPreset(popup, 'Slowed');
    await expect(preserve).not.toBeChecked();
    await meter.expectPeak(toneHz * 0.84);
    await preserve.check();
    await meter.expectPeak(toneHz);
    await useIndependentPitch(popup);
    await meter.expectPeak(toneHz * 2 ** (-3 / 12));
    const reopened = await reopenPopup(popup, mediaTab);
    await expect(pitchMethod(reopened)).toHaveValue('independent');
    await pickPreset(reopened, 'Nostalgic');
    await expect(reopened.getByRole('slider', { name: 'Pitch' })).toHaveAttribute('aria-valuetext', '-2 st');
    await pitchMethod(reopened).selectOption('speed-linked');
    await expect(reopened.getByRole('checkbox', { name: 'Preserve pitch' })).not.toBeChecked();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.89, preservesPitch: false });
    await expect(reopened.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
  });

  test('a running pitch processor failure restores native pitch without disabling effects', async ({
    mediaTab,
    popup,
    meter,
  }) => {
    await pickPreset(popup, 'Slowed');
    await useIndependentPitch(popup);
    await meter.expectPeak(toneHz * 2 ** (-3 / 12));
    await popup.evaluate(async (tabId) => {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const node = Reflect.get(globalThis, Symbol.for('nightcorify.testPitchNode'));
          if (!(node instanceof AudioWorkletNode)) throw new Error('No pitch processor is connected.');
          node.dispatchEvent(new Event('processorerror'));
        },
      });
    }, mediaTab.tabId);
    await expect(status(popup)).toContainText('Independent pitch unavailable.');
    await expect(pitchMethod(popup)).toBeHidden();
    await expect(popup.getByRole('checkbox', { name: 'Preserve pitch' })).not.toBeChecked();
    await expect(popup.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
    await meter.expectPeak(toneHz * 0.84);
  });

  test('wet reverb leaves a tail that fades after the player pauses', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Ultra slowed');
    await popup.locator('summary', { hasText: 'Reverb' }).click();
    await popup.getByRole('slider', { name: 'Reverb mix' }).press('End');
    const wetFrom = ((await meter.read())?.time ?? 0) + 0.3;
    await expect
      .poll(async () => {
        const reading = await meter.read();
        return reading && reading.time > wetFrom ? reading.rms : 0;
      })
      .toBeGreaterThan(0.01);
    await pause(mediaTab);
    const pausedAt = (await meter.read())?.time ?? 0;
    await expect
      .poll(async () => (await meter.read())?.time ?? 0, { intervals: [20] })
      .toBeGreaterThan(pausedAt + 0.26);
    expect((await meter.read())?.rms).toBeGreaterThan(0.001);
    await expect.poll(async () => (await meter.read())?.rms ?? Infinity).toBeLessThan(0.0001);
  });

  test('delay echoes the tone after the player pauses', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.locator('summary', { hasText: 'Delay' }).click();
    await popup.getByRole('checkbox', { name: 'Delay on' }).check();
    await popup.getByRole('slider', { name: 'Delay time' }).press('End');
    await expect(status(popup)).toHaveText('Live on this tab.');
    await meter.expectPeak(toneHz * 1.26);
    await expect.poll(async () => (await meter.read())?.time ?? 0).toBeGreaterThan(1.2);
    await pause(mediaTab);
    const pausedAt = (await meter.read())?.time ?? 0;
    await expect.poll(async () => (await meter.read())?.time ?? 0, { intervals: [20] }).toBeGreaterThan(pausedAt + 0.5);
    expect((await meter.read())?.rms).toBeGreaterThan(0.001);
  });

  test('the Nostalgic tape keeps the tone at its slowed pitch', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Nostalgic');
    await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', 0.89);
    await expect(status(popup)).toHaveText('Live on this tab.');
    await meter.expectPeak(toneHz * 0.89);
  });

  test('reverb works without native cancel-and-hold automation', async ({ mediaTab, popup, meter }) => {
    await popup.evaluate(async (tabId) => {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          Object.defineProperty(AudioParam.prototype, 'cancelAndHoldAtTime', { value: undefined });
        },
      });
    }, mediaTab.tabId);
    await pickPreset(popup, 'Nostalgic');
    await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', 0.89);
    await expect(status(popup)).toHaveText(/^(Live on this tab\.|Independent pitch unavailable\.)/);
    await popup.locator('summary', { hasText: 'Reverb' }).click();
    await popup.getByRole('slider', { name: 'Reverb mix' }).press('End');
    const wetFrom = ((await meter.read())?.time ?? 0) + 0.3;
    await expect
      .poll(async () => {
        const reading = await meter.read();
        return reading && reading.time > wetFrom ? reading.rms : 0;
      })
      .toBeGreaterThan(0.01);
    await pause(mediaTab);
    const pausedAt = (await meter.read())?.time ?? 0;
    await expect
      .poll(async () => (await meter.read())?.time ?? 0, { intervals: [20] })
      .toBeGreaterThan(pausedAt + 0.22);
    expect((await meter.read())?.rms).toBeGreaterThan(0.001);
  });

  test('turning effects off plays the dry tone at the site speed and pitch', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Nostalgic');
    await expect(status(popup)).toHaveText('Live on this tab.');
    await popup.getByRole('button', { name: 'Effects' }).click();
    await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', siteSpeed);
    await meter.expectPeak(toneHz);
  });
});
