import { expect, type Page } from '@playwright/test';
import { test } from './fixtures/audio-meter';
import { playerState, siteSpeed, toneHz } from './fixtures/extension';
import { pickPreset, status } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

const pause = (page: Page) => page.locator('audio,video').evaluate((media: HTMLMediaElement) => media.pause());

test.describe('Signalsmith audio', () => {
  test.use({ allowWasm: true });

  test('Pitch Shift changes the playing tone without changing playback speed', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Slowed');
    await popup.getByRole('checkbox', { name: 'Preserve pitch' }).check();
    await meter.expectPeak(toneHz);
    const toggle = popup.getByRole('checkbox', { name: 'Pitch Shift on' });
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await popup.locator('#pitch-header').click();
    const shift = popup.getByRole('slider', { name: 'Pitch shift in semitones' });
    await shift.press('End');
    await expect(shift).toHaveAttribute('aria-valuetext', '+12 st');
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
    await meter.expectPeak(toneHz * 2);
    await shift.fill('-3');
    await meter.expectPeak(toneHz * 2 ** (-3 / 12));
    await shift.fill('-6');
    await meter.expectPeak(toneHz * 2 ** (-6 / 12));
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.84, preservesPitch: true });
    await toggle.uncheck();
    await meter.expectPeak(toneHz);
  });

  test('Pitch Shift works without native cancel-and-hold automation', async ({ mediaTab, popup, meter }) => {
    await popup.evaluate(async (tabId) => {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          Object.defineProperty(AudioParam.prototype, 'cancelAndHoldAtTime', { value: undefined });
        },
      });
    }, mediaTab.tabId);
    await pickPreset(popup, 'Slowed');
    await popup.getByRole('checkbox', { name: 'Pitch Shift on' }).check();
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
    await meter.expectPeak(toneHz * 0.84 * 2 ** (3 / 12));
  });
});

test.describe('audio effects', () => {
  test('Hard Clipper cuts both polarities and keeps a fixed, live scope', async ({ popup, meter }) => {
    await pickPreset(popup, 'Nightcore');
    const header = popup.locator('#clipper-header');
    const toggle = popup.getByRole('checkbox', { name: 'Hard Clipper on' });
    const drive = popup.getByRole('slider', { name: 'Hard Clipper drive' });
    const ceiling = popup.getByRole('slider', { name: 'Hard Clipper ceiling' });
    const scope = popup.locator('#clipper-scope');
    const guides = popup.locator('#clipper-guides');
    const input = popup.locator('#clipper-input');
    const output = popup.locator('#clipper-output');
    const fundamental = toneHz * 1.26;
    await header.click();
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    const initialGuides = await guides.getAttribute('d');
    await drive.press('End');
    await expect(guides).toHaveAttribute('d', initialGuides!);
    await ceiling.press('Home');
    await expect(guides).not.toHaveAttribute('d', initialGuides!);

    const box = (await scope.boundingBox())!;
    expect(box.height).toBeCloseTo(box.width);
    expect((await drive.boundingBox())!.width).toBeGreaterThan(box.width);
    const y = (path: string | null) =>
      [...(path ?? '').matchAll(/[ML][\d.]+ (-?[\d.]+)/g)].map(([, value]) => Number(value));
    const limit = 10 ** (-12 / 20) * (36 / 1.25);
    await expect
      .poll(async () => {
        const pre = y(await input.getAttribute('d'));
        const post = y(await output.getAttribute('d'));
        return (
          Math.min(...pre) < 40 - limit - 1 &&
          Math.max(...pre) > 40 + limit + 1 &&
          Math.abs(Math.min(...post) - (40 - limit)) < 0.05 &&
          Math.abs(Math.max(...post) - (40 + limit)) < 0.05
        );
      })
      .toBe(true);
    const harmonicDb = async () => (await meter.read(fundamental * 3))?.relativeDb;
    await expect.poll(async () => (await harmonicDb()) ?? -Infinity).toBeGreaterThan(-25);
    await header.click();
    await expect(output).toHaveAttribute('d', '');
    await expect.poll(async () => (await harmonicDb()) ?? -Infinity).toBeGreaterThan(-25);
    await toggle.uncheck();
    await expect.poll(async () => (await harmonicDb()) ?? Infinity).toBeLessThan(-55);
    await toggle.check();
    await header.click();
    await expect(drive).toHaveAttribute('aria-valuetext', '+24 dB');
    await expect(ceiling).toHaveAttribute('aria-valuetext', '-12 dB');
    await expect(output).toHaveAttribute('d', /^M/);
  });

  test('Hard Clipper scope recovers from one failed read without reopening', async ({ popup }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.evaluate(() => {
      let failed = false;
      chrome.tabs.sendMessage = new Proxy(chrome.tabs.sendMessage, {
        apply(target, receiver, args) {
          if (!failed && args[1]?.type === 'nightcorify:clip-scope') {
            failed = true;
            document.body.setAttribute('data-scope-read-failed', '');
            return Promise.reject(new Error('Test scope read failure'));
          }
          return Reflect.apply(target, receiver, args);
        },
      });
    });
    await popup.getByRole('checkbox', { name: 'Hard Clipper on' }).check();
    await popup.locator('#clipper-header').click();
    await expect(popup.locator('body')).toHaveAttribute('data-scope-read-failed', '');
    await expect(popup.locator('#clipper-output')).toHaveAttribute('d', /^M/);
  });

  test('a page that blocks WebAssembly keeps native playback and the other effects', async ({ popup, meter }) => {
    await pickPreset(popup, 'Slowed');
    await popup.getByRole('checkbox', { name: 'Pitch Shift on' }).check();
    await expect(status(popup)).toHaveAttribute('data-phase', 'pitch-error', { timeout: 8000 });
    await meter.expectPeak(toneHz * 0.84);
    await expect(popup.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
    await popup.getByRole('checkbox', { name: 'Pitch Shift on' }).uncheck();
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
  });

  test('switching presets changes the tone with no long gaps', async ({ popup, meter }) => {
    await pickPreset(popup, 'Slowed');
    await meter.expectPeak(toneHz * 0.84);
    for (const [preset, speed] of [
      ['Ultra slowed', 0.7],
      ['Daycore', 0.8],
      ['Nostalgic', 0.89],
      ['Nightcore', 1.26],
    ] as const) {
      await meter.startTracking();
      await pickPreset(popup, preset);
      await meter.expectPeak(toneHz * speed);
      const { gapMs } = await meter.stopTracking();
      expect.soft(gapMs, `${preset} gap (ms)`).toBeLessThan(20);
    }

    await meter.startTracking();
    for (const preset of ['Slowed', 'Nightcore', 'Daycore', 'Hyper nightcore', 'Ultra slowed']) {
      await pickPreset(popup, preset);
    }
    await meter.expectPeak(toneHz * 0.7);
    expect((await meter.stopTracking()).gapMs).toBeLessThan(20);
  });

  test('toggling reverb at a fixed speed keeps the routed tone free of pops and gaps', async ({ popup, meter }) => {
    await pickPreset(popup, 'Nostalgic');
    await meter.expectPeak(toneHz * 0.89);
    await meter.startTracking();
    const reverb = popup.getByRole('checkbox', { name: 'Reverb on' });
    await reverb.uncheck();
    await reverb.check();
    await meter.expectPeak(toneHz * 0.89);
    const { gapMs, step } = await meter.stopTracking();
    expect(gapMs).toBeLessThan(20);
    expect(step).toBeLessThan(0.18);
  });

  test('Preserve pitch restores the original tone without changing speed or disabling effects', async ({
    mediaTab,
    popup,
    meter,
  }) => {
    const preserve = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    await pickPreset(popup, 'Slowed');
    const playback = popup.locator('h2', { hasText: 'Playback' }).locator('+ div');
    await expect(playback.locator('input, select')).toHaveCount(2);
    await expect(playback.getByRole('slider', { name: 'Speed' })).toBeVisible();
    const resultingPitch = playback.getByRole('status', { name: 'Resulting pitch' });
    await expect(resultingPitch).toHaveText('-3 st');
    await expect(preserve).toBeVisible();
    await expect(preserve).not.toBeChecked();
    await meter.expectPeak(toneHz * 0.84);
    await preserve.check();
    await expect(resultingPitch).toHaveText('0 st');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.84, preservesPitch: true });
    await meter.expectPeak(toneHz);
    await expect(popup.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
    await preserve.uncheck();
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
    await pause(mediaTab.page);
    const pausedAt = (await meter.read())?.time ?? 0;
    await expect
      .poll(async () => (await meter.read())?.time ?? 0, { intervals: [20] })
      .toBeGreaterThan(pausedAt + 0.26);
    expect((await meter.read())?.rms).toBeGreaterThan(0.001);
    await expect.poll(async () => (await meter.read())?.rms ?? Infinity).toBeLessThan(0.0001);
  });

  test('distortion adds harmonics, Tone filters them, and bypass restores the dry signal', async ({ popup, meter }) => {
    await pickPreset(popup, 'Nightcore');
    const fundamental = toneHz * 1.26;
    await popup.locator('#distortion-header').click();
    const toggle = popup.getByRole('checkbox', { name: 'Distortion on' });
    const drive = popup.getByRole('slider', { name: 'Distortion drive' });
    const mix = popup.getByRole('slider', { name: 'Distortion mix' });
    const tone = popup.getByRole('slider', { name: 'Distortion tone' });
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await drive.press('End');
    await mix.press('End');
    await expect(mix).toHaveAttribute('aria-valuetext', '100%');
    await meter.expectPeak(fundamental);
    const harmonicDb = async () => (await meter.read(fundamental * 3))?.relativeDb;
    await expect.poll(async () => (await harmonicDb()) ?? -Infinity).toBeGreaterThan(-25);
    const bright = (await harmonicDb())!;

    await tone.press('Home');
    await expect(tone).toHaveAttribute('aria-valuetext', '0.5 kHz');
    await expect.poll(async () => (await harmonicDb()) ?? Infinity).toBeLessThan(bright - 10);
    await toggle.uncheck();
    await expect.poll(async () => (await harmonicDb()) ?? Infinity).toBeLessThan(-55);
    await toggle.check();
    await expect(mix).toHaveAttribute('aria-valuetext', '100%');
  });

  test('distortion preamp boosts the wet signal without boosting bypassed audio', async ({ popup, meter }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.locator('#distortion-header').click();
    const toggle = popup.getByRole('checkbox', { name: 'Distortion on' });
    const preamp = popup.getByRole('slider', { name: 'Distortion preamp' });
    const mix = popup.getByRole('slider', { name: 'Distortion mix' });
    const fundamental = toneHz * 1.26;
    const harmonicDb = async () => (await meter.read(fundamental * 3))?.relativeDb;
    await expect(preamp).toHaveAttribute('aria-valuetext', '0 dB');
    await toggle.check();
    await toggle.uncheck();
    await meter.expectPeak(fundamental);
    const dryFrom = (await meter.read())!.time + 0.3;
    await expect.poll(async () => (await meter.read())?.time ?? 0).toBeGreaterThan(dryFrom);
    const dryRms = (await meter.read())!.rms;
    await popup.getByRole('slider', { name: 'Distortion drive' }).press('Home');
    await mix.press('End');
    const wetFrom = (await meter.read())!.time + 0.3;
    await expect.poll(async () => (await meter.read())?.time ?? 0).toBeGreaterThan(wetFrom);
    const unityHarmonicDb = (await harmonicDb()) ?? Infinity;
    await preamp.press('End');
    await expect(preamp).toHaveAttribute('aria-valuetext', '+24 dB');
    await expect
      .poll(async () => (await harmonicDb()) ?? -Infinity)
      .toBeGreaterThan(Math.max(unityHarmonicDb + 12, -35));
    await toggle.uncheck();
    await expect.poll(async () => (await harmonicDb()) ?? Infinity).toBeLessThan(-55);
    await expect.poll(async () => Math.abs(((await meter.read())?.rms ?? 0) - dryRms)).toBeLessThan(0.01);
  });

  test('the Nostalgic tape keeps the tone at its slowed pitch', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Nostalgic');
    await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', 0.89);
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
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
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
    await popup.locator('summary', { hasText: 'Reverb' }).click();
    await popup.getByRole('slider', { name: 'Reverb mix' }).press('End');
    const wetFrom = ((await meter.read())?.time ?? 0) + 0.3;
    await expect
      .poll(async () => {
        const reading = await meter.read();
        return reading && reading.time > wetFrom ? reading.rms : 0;
      })
      .toBeGreaterThan(0.01);
    await pause(mediaTab.page);
    const pausedAt = (await meter.read())?.time ?? 0;
    await expect
      .poll(async () => (await meter.read())?.time ?? 0, { intervals: [20] })
      .toBeGreaterThan(pausedAt + 0.22);
    expect((await meter.read())?.rms).toBeGreaterThan(0.001);
  });

  test('turning effects off plays the dry tone at the site speed and pitch', async ({ mediaTab, popup, meter }) => {
    await pickPreset(popup, 'Nostalgic');
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
    await popup.getByRole('button', { name: 'Effects' }).click();
    await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', siteSpeed);
    await meter.expectPeak(toneHz);
  });
});
