import { expect, type Page } from '@playwright/test';
import { origin, playerState, reopenPopup, test } from './fixtures/extension';
import { pickPreset, presetPicker, saveAsPreset, status } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

const siteMemoryKey = `limitedOrigin:${origin}`;

test.describe('limited controls', () => {
  test.use({ crossOriginMedia: true });

  test('limited presets and playback controls set native speed and pitch preservation', async ({ mediaTab, popup }) => {
    const preservePitch = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const resultingPitch = popup.getByRole('status', { name: 'Resulting pitch' });
    await expect(status(popup)).toHaveAttribute('data-player-mode', 'limited');
    await expect(popup.getByText('Audio effects are not available for this site.')).toBeVisible();
    await expect(popup.getByRole('heading', { name: 'Effects chain' })).toBeHidden();
    await expect(popup.getByRole('checkbox', { name: 'EQ on' })).toBeHidden();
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
    await expect(resultingPitch).toHaveText('-6.2 st');
    await speed.fill('1.67');
    await expect(resultingPitch).toHaveText('+8.9 st');
    await mediaTab.page.locator('video').evaluate((video: HTMLVideoElement) => {
      video.playbackRate = 2;
    });
    await expect(resultingPitch).toHaveText('+12 st');
    await preservePitch.check();
    await expect(resultingPitch).toHaveText('0 st');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.67, preservesPitch: true });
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
    await expect(speed).toHaveAttribute('aria-valuetext', '1.26x');
    await expect(presetPicker(popup).locator('option[value="m:Late night"]')).toHaveCount(0);
    await speed.fill('1.35');
    await saveAsPreset(popup, 'Late night');

    await video.evaluate((media: HTMLMediaElement) => media.play());
    await audio.evaluate((media: HTMLMediaElement) => media.pause());
    await expect(status(popup)).toHaveAttribute('data-player-mode', 'limited');
    await expect(speed).toHaveAttribute('aria-valuetext', '1.67x');
    await expect(popup.getByRole('checkbox', { name: 'Preserve pitch' })).toBeChecked();
    await expect(presetPicker(popup)).toHaveValue('m:Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expect(presetPicker(popup).locator('option[value="m:Late night"]')).toHaveCount(0);

    await audio.evaluate((media: HTMLMediaElement) => media.play());
    await video.evaluate((media: HTMLMediaElement) => media.pause());
    await expect(speed).toHaveAttribute('aria-valuetext', '1.35x');
    await expect(popup.getByRole('checkbox', { name: 'Preserve pitch' })).not.toBeChecked();
    await expect(presetPicker(popup)).toHaveValue('m:Late night');

    await audio.evaluate((media: HTMLMediaElement) => media.pause());
    await popup.getByRole('button', { name: 'Effects' }).press('Space');
    await expect(status(popup)).toHaveAttribute('data-phase', 'off');
    await expect(speed).toBeVisible();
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
    await expect(status(remembered)).toHaveAttribute('data-player-mode', 'limited');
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
    await expect(status(cleared)).toHaveAttribute('data-player-mode', 'full');
    await expect(status(cleared)).toHaveAttribute('data-phase', 'off');
  });
});
