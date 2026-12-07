import { expect, type Page } from '@playwright/test';
import { initSettings } from '../../src/domain/mix-settings';
import { origin, playerState, reopenPopup, test } from './fixtures/extension';
import { expectNoUserPresets, pickPreset, presetPicker, saveAsPreset, selectedPreset, status } from './fixtures/popup';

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
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
    await expect(speed).toHaveAttribute('aria-valuetext', '1.00x');
    await expect(preservePitch).not.toBeChecked();

    await presetPicker(popup).click();
    await expect(popup.locator('#preset-options [role="group"][aria-label="Built-in"] [role="option"]')).toHaveText([
      'Sped up',
      'Nightcore',
      'Hyper nightcore',
      'Slowed',
      'Ultra slowed',
    ]);
    await popup.getByRole('option', { name: 'Ultra slowed' }).click();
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
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1, preservesPitch: false });
  });

  test('the page grows to fit the open menu so the popup window does not clip it', async ({ popup }) => {
    await expect(status(popup)).toHaveAttribute('data-player-mode', 'limited');
    const pageHeight = () => popup.evaluate(() => document.documentElement.offsetHeight);
    const closedHeight = await pageHeight();
    await popup.getByRole('button', { name: 'Menu' }).click();
    const menu = popup.locator('#menu');
    await expect(menu).toBeVisible();
    const menuBottom = await menu.evaluate((element) => element.getBoundingClientRect().bottom);
    expect(menuBottom).toBeGreaterThan(closedHeight);
    await expect.poll(pageHeight).toBeGreaterThan(menuBottom);

    await menu.press('Escape');
    await expect(menu).toBeHidden();
    await expect.poll(pageHeight).toBe(closedHeight);
  });

  test('switching streams restores each mode and keeps same-name presets separate', async ({ mediaTab, popup }) => {
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const video = mediaTab.page.locator('video');
    await pickPreset(popup, 'Hyper nightcore');
    await speed.fill('1.67');
    const limitedId = await saveAsPreset(popup, 'Late night');
    await popup.getByRole('checkbox', { name: 'Preserve pitch' }).check();
    await expect(selectedPreset(popup)).toHaveText('Late night *');
    await popup.keyboard.press('ControlOrMeta+S');
    await expect(selectedPreset(popup)).toHaveText('Late night');

    await video.evaluate(async (media: HTMLMediaElement, src) => {
      const audio = document.createElement('audio');
      audio.src = src;
      document.body.append(audio);
      await audio.play();
      media.pause();
    }, `${origin}/tone.wav`);
    const audio = mediaTab.page.locator('audio');
    await expect(speed).toHaveAttribute('aria-valuetext', '1.26x');
    await expectNoUserPresets(popup);
    await speed.fill('1.35');
    const fullId = await saveAsPreset(popup, 'Late night');

    await video.evaluate((media: HTMLMediaElement) => media.play());
    await audio.evaluate((media: HTMLMediaElement) => media.pause());
    await expect(status(popup)).toHaveAttribute('data-player-mode', 'limited');
    await expect(speed).toHaveAttribute('aria-valuetext', '1.67x');
    await expect(popup.getByRole('checkbox', { name: 'Preserve pitch' })).toBeChecked();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', limitedId);
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expectNoUserPresets(popup);

    await audio.evaluate((media: HTMLMediaElement) => media.play());
    await video.evaluate((media: HTMLMediaElement) => media.pause());
    await expect(speed).toHaveAttribute('aria-valuetext', '1.35x');
    await expect(popup.getByRole('checkbox', { name: 'Preserve pitch' })).not.toBeChecked();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', fullId);

    await audio.evaluate((media: HTMLMediaElement) => media.pause());
    await popup.getByRole('button', { name: 'Effects' }).press('Space');
    await expect(status(popup)).toHaveAttribute('data-phase', 'off');
    await expect(speed).toBeVisible();
  });

  test('Save as does not write to the other mode before the popup updates', async ({ popup }) => {
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Save as…' }).click();
    await popup.getByRole('textbox', { name: 'Preset name' }).fill('Limited draft');

    const displayedMode = await popup.evaluate(
      (settings) =>
        new Promise<string | undefined>((resolve) => {
          const send = chrome.tabs.sendMessage;
          chrome.tabs.sendMessage = new Proxy(send, {
            apply(target, receiver, args) {
              if (args[1]?.type !== 'nightcorify:get') return Reflect.apply(target, receiver, args);
              chrome.tabs.sendMessage = send;
              return new Promise((reply) => {
                setTimeout(async () => {
                  reply({ mode: 'full', settings, enabled: false, phase: 'off' });
                  await Promise.resolve();
                  await Promise.resolve();
                  const displayedMode = document.getElementById('status')?.dataset.playerMode;
                  document.querySelector<HTMLButtonElement>('#save-form button[type="submit"]')?.click();
                  resolve(displayedMode);
                }, 0);
              });
            },
          });
        }),
      initSettings,
    );
    expect(displayedMode).toBe('limited');
    await expect(popup.getByRole('textbox', { name: 'Preset name' })).toBeHidden();
    const stored = await popup.evaluate(() => chrome.storage.local.get(['userPresetsFull', 'userPresetsLimited']));
    expect(stored.userPresetsFull).toBeUndefined();
    expect(stored.userPresetsLimited).toBeUndefined();
  });

  test('reopening with a deleted Limited preset keeps speed and pitch preservation', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Hyper nightcore');
    await popup.getByRole('checkbox', { name: 'Preserve pitch' }).check();
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expectNoUserPresets(popup);
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.5, preservesPitch: true });

    const reopened = await reopenPopup(popup, mediaTab);
    await expect(reopened.getByRole('button', { name: 'Playback controls' })).toHaveAttribute('aria-pressed', 'true');
    await expect(presetPicker(reopened)).toHaveAttribute('data-value', '');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.5, preservesPitch: true });
  });

  test('a late Save as completion leaves the new mode’s form and focus alone', async ({ mediaTab, popup }) => {
    await popup.evaluate(() => {
      chrome.storage.local.set = new Proxy(chrome.storage.local.set, {
        apply(target, receiver, args) {
          if (!args[0]?.userPresetsLimited) return Reflect.apply(target, receiver, args);
          return new Promise((resolve, reject) => {
            document.addEventListener(
              'complete-test-save',
              () => void Reflect.apply(target, receiver, args).then(resolve, reject),
              { once: true },
            );
          });
        },
      });
    });
    const open = async () => {
      await popup.getByRole('button', { name: 'Menu' }).click();
      await popup.getByRole('button', { name: 'Save as…' }).click();
    };
    const input = popup.getByRole('textbox', { name: 'Preset name' });
    const submit = popup.getByRole('button', { name: 'OK' });
    await open();
    await input.fill('Limited preset');
    await submit.click();
    await expect(submit).toBeDisabled();

    await mediaTab.page.locator('video').evaluate(async (media: HTMLMediaElement, src) => {
      const audio = document.createElement('audio');
      audio.src = src;
      document.body.append(audio);
      await audio.play();
      media.pause();
    }, `${origin}/tone.wav`);
    await expect(status(popup)).toHaveAttribute('data-player-mode', 'full');
    await expect(input).toBeHidden();
    await open();
    await input.fill('Full mode draft');

    await popup.evaluate(() => document.dispatchEvent(new Event('complete-test-save')));
    await expect
      .poll(() =>
        popup.evaluate(async () => {
          const { userPresetsLimited } = await chrome.storage.local.get('userPresetsLimited');
          const library = userPresetsLimited as { entries: Record<string, { name: string }> } | undefined;
          return Object.values(library?.entries ?? {}).map(({ name }) => name);
        }),
      )
      .toEqual(['Limited preset']);
    await expect(input).toHaveValue('Full mode draft');
    await expect(input).toBeFocused();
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
