import { expect, type Page } from '@playwright/test';
import { playerState, reopenPopup, siteSpeed, test } from './fixtures/extension';
import {
  expectNoUserPresets,
  pickPreset,
  presetPicker,
  saveAsPreset,
  selectedPreset,
  status,
  unitOrder,
} from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

test.describe('popup controls', () => {
  test('the popup loads its skin art', async ({ popup }) => {
    await expect
      .poll(() => popup.locator('img[src="/miku.png"]').evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('a fresh popup starts on Nightcore', async ({ popup }) => {
    await expect(presetPicker(popup)).toHaveAttribute('data-value', 'b:nightcore');
  });

  test('full controls do not wait for limited presets or the skin', async ({ mediaTab, popup }) => {
    await popup.context().addInitScript(() => {
      if (location.protocol !== 'chrome-extension:') return;
      const { promise, resolve } = Promise.withResolvers();
      document.addEventListener('test:release-storage', () => resolve(undefined), { once: true });
      chrome.storage.local.get = new Proxy(chrome.storage.local.get, {
        apply(target, receiver, args) {
          if (args[0] === 'userPresetsLimited' || args[0] === 'scheme') {
            return promise.then(() => Reflect.apply(target, receiver, args));
          }
          return Reflect.apply(target, receiver, args);
        },
      });
    });

    const reopened = await reopenPopup(popup, mediaTab);
    await expect(reopened.getByRole('slider', { name: 'Speed' })).toBeEnabled();
    await reopened.getByRole('button', { name: 'Menu' }).click();
    const skin = reopened.getByRole('button', { name: 'Cassette' });
    await expect(skin).toBeDisabled();
    await reopened.evaluate(() => document.dispatchEvent(new Event('test:release-storage')));
    await expect(skin).toBeEnabled();
  });

  test('the Nightcore preset speeds up the player with its pitch', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.26, preservesPitch: false });
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
  });

  test('a reopened popup shows the preset the tab is playing', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    await expect(presetPicker(await reopenPopup(popup, mediaTab))).toHaveAttribute('data-value', 'b:nightcore');
  });

  test('full presets restore their saved Preserve pitch setting', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nostalgic');
    const preserve = popup.getByRole('checkbox', { name: 'Preserve pitch' });
    await preserve.check();
    await saveAsPreset(popup, 'Original pitch');
    await preserve.uncheck();
    await expect(selectedPreset(popup)).toHaveText('Original pitch *');
    await pickPreset(popup, 'Nightcore');
    const reopened = await reopenPopup(popup, mediaTab);
    await pickPreset(reopened, 'Original pitch');
    const reopenedPreserve = reopened.getByRole('checkbox', { name: 'Preserve pitch' });
    await expect(reopenedPreserve).toBeChecked();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.89, preservesPitch: true });
    await reopened.getByRole('button', { name: 'Menu' }).click();
    await reopened.getByRole('button', { name: 'Init settings' }).click();
    await expect(reopenedPreserve).not.toBeChecked();
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1, preservesPitch: false });
  });

  test('Init resets playback controls and every effect, and Save needs a name', async ({ popup }) => {
    await pickPreset(popup, 'Nostalgic');
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Init settings' }).click();
    await expect(popup.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', '1.00x');
    for (const effect of ['tape', 'distortion', 'reverb', 'pitch', 'clipper'])
      await expect(popup.locator(`#${effect}-summary`)).toHaveText('off');
    await expect
      .poll(() => unitOrder(popup))
      .toEqual(['pitch-unit', 'tape-unit', 'distortion-unit', 'eq-unit', 'reverb-unit', 'clipper-unit']);
    await expect(presetPicker(popup)).toHaveAttribute('data-value', 'init');
    await expect(popup.locator('#preset-label')).toHaveText('Init');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await expect(popup.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await popup.keyboard.press('Escape');
    await popup.getByRole('slider', { name: 'Speed' }).press('ArrowRight');
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
  });

  test('the next preset button flips to the following preset', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.getByRole('button', { name: 'Next preset' }).click();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', 'b:hyper nightcore');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 1.5, preservesPitch: false });
  });

  test('the power button restores the site speed and pitch', async ({ mediaTab, popup }) => {
    await pickPreset(popup, 'Nightcore');
    const power = popup.getByRole('button', { name: 'Effects' });
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await power.press('Space');
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: siteSpeed, preservesPitch: true });
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    await expect(status(popup)).toHaveAttribute('data-phase', 'off');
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

  test('the tape tone slider moves in octaves', async ({ popup }) => {
    await popup.locator('summary', { hasText: 'Tape' }).click();
    const tone = popup.getByRole('slider', { name: 'Tape tone' });
    await tone.fill('1');
    await expect(tone).toHaveAttribute('aria-valuetext', '5.0 kHz');
    await tone.fill('2');
    await expect(tone).toHaveAttribute('aria-valuetext', '10.0 kHz');
    await tone.press('End');
    await expect(popup.locator('#tape-summary')).toHaveText('off');
  });

  test('Save as keeps the mix as a user preset', async ({ mediaTab, popup }) => {
    await popup.getByRole('slider', { name: 'Speed' }).press('ArrowRight');
    const id = await saveAsPreset(popup, 'Late night');
    await expect(presetPicker(await reopenPopup(popup, mediaTab))).toHaveAttribute('data-value', id);
  });

  test('selects same-name copies by ID and restores an unsaved edit after reopening', async ({ mediaTab, popup }) => {
    const first = await saveAsPreset(popup, 'Late night');
    const second = await saveAsPreset(popup, 'Late night');
    expect(second).not.toBe(first);
    await expect(selectedPreset(popup)).toHaveText('Late night 2');
    const selectedNumber = selectedPreset(popup).getByText('2', { exact: true });
    expect(
      await selectedNumber.evaluate(
        (node) => node.getBoundingClientRect().right - node.parentElement!.getBoundingClientRect().right,
      ),
    ).toBeCloseTo(0);

    const picker = presetPicker(popup);
    const options = popup.locator('#preset-options [role="option"]');
    await expect(options).toHaveCount(0);
    await picker.press('Enter');
    const number = popup.getByRole('option', { name: 'Late night 1' }).getByText('1', { exact: true });
    await expect(number).toHaveText('1');
    expect(
      await number.evaluate((node) => {
        const row = node.parentElement!;
        return (
          row.getBoundingClientRect().right -
          node.getBoundingClientRect().right -
          parseFloat(getComputedStyle(row).paddingRight)
        );
      }),
    ).toBeCloseTo(0);
    expect(
      await number.evaluate((node) => getComputedStyle(node).color !== getComputedStyle(node.parentElement!).color),
    ).toBe(true);
    await picker.press('ArrowUp');
    await picker.press('Enter');
    await expect(picker).toHaveAttribute('data-value', first);
    await expect(picker).toBeFocused();
    await picker.press('Enter');
    await picker.press('ArrowDown');
    await picker.press('Escape');
    await expect(picker).toHaveAttribute('data-value', first);
    await expect(picker).toHaveAttribute('aria-expanded', 'false');
    await expect(options).toHaveCount(0);

    await pickPreset(popup, 'Late night 2');
    await expect.poll(() => playerState(mediaTab)).toMatchObject({ speed: 1.26 });
    const saved = await reopenPopup(popup, mediaTab);
    await expect(presetPicker(saved)).toHaveAttribute('data-value', second);
    await expect(selectedPreset(saved)).toHaveText('Late night 2');

    const speed = saved.getByRole('slider', { name: 'Speed' });
    await speed.press('ArrowRight');
    const editedSpeed = await speed.getAttribute('aria-valuetext');
    await expect.poll(() => playerState(mediaTab)).toMatchObject({ speed: 1.27 });
    const reopened = await reopenPopup(saved, mediaTab);
    await expect(presetPicker(reopened)).toHaveAttribute('data-value', second);
    await expect(selectedPreset(reopened)).toHaveText('Late night * 2');
    await expect(reopened.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', editedSpeed!);

    await reopened.keyboard.press('ControlOrMeta+S');
    await expect(selectedPreset(reopened)).toHaveText('Late night 2');
    await pickPreset(reopened, 'Late night 1');
    await expect(reopened.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', '1.26x');
    await reopened.getByRole('button', { name: 'Menu' }).click();
    await reopened.getByRole('button', { name: 'Delete preset' }).click();
    await pickPreset(reopened, 'Late night');
    await expect(presetPicker(reopened)).toHaveAttribute('data-value', second);
    await expect(reopened.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', editedSpeed!);
  });

  test('preset errors survive polling and clear on retry or dismissal', async ({ popup }) => {
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('slider', { name: 'Speed' }).press('ArrowRight');
    await popup.evaluate(() => {
      let failSave = true;
      chrome.storage.local.set = new Proxy(chrome.storage.local.set, {
        apply(target, receiver, args) {
          const order = args[0]?.userPresetsFull?.order;
          if (order?.length === 0) return Promise.reject(new Error('Test preset delete failure'));
          if (order && failSave) {
            failSave = false;
            return Promise.reject(new Error('Test preset save failure'));
          }
          return Reflect.apply(target, receiver, args);
        },
      });
      let polls = 0;
      chrome.tabs.sendMessage = new Proxy(chrome.tabs.sendMessage, {
        apply(target, receiver, args) {
          return Reflect.apply(target, receiver, args).then((state: unknown) => {
            if (args[1]?.type === 'nightcorify:get') document.body.dataset.testPolls = String(++polls);
            return state;
          });
        },
      });
    });

    const alert = popup.getByRole('alert');
    const pollCount = () => popup.locator('body').evaluate((body) => Number(body.dataset.testPolls ?? 0));
    await popup.keyboard.press('ControlOrMeta+S');
    await expect(alert).toHaveText('Could not save presets.');
    const previous = await pollCount();
    await expect.poll(pollCount).toBeGreaterThan(previous + 1);
    await expect(alert).toHaveText('Could not save presets.');
    await expect(status(popup)).toHaveAttribute('data-phase', 'off');
    await popup.keyboard.press('ControlOrMeta+S');
    await expect(alert).toHaveCount(0);
    await expect(selectedPreset(popup)).toHaveText('Late night');

    const menu = popup.getByRole('button', { name: 'Menu' });
    await menu.click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expect(alert).toHaveText('Could not delete preset.');
    await popup.getByRole('button', { name: 'Dismiss' }).click();
    await expect(alert).toHaveCount(0);
    await expect(menu).toBeFocused();
  });

  test('Save as keeps the name after a failed write and restores focus on retry or cancel', async ({ popup }) => {
    await popup.evaluate(() => {
      let failed = false;
      chrome.storage.local.set = new Proxy(chrome.storage.local.set, {
        apply(target, receiver, args) {
          if (!failed && args[0]?.userPresetsFull) {
            failed = true;
            return Promise.reject(new Error('Test preset write failure'));
          }
          return Reflect.apply(target, receiver, args);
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
    await input.fill('   ');
    await submit.click();
    await expect(popup.getByRole('alert')).toHaveText('Enter a preset name.');
    await expect(input).toHaveAttribute('aria-invalid', 'true');

    await input.fill('  Late night  ');
    await submit.click();
    await expect(popup.getByRole('alert')).toHaveText('Could not save presets. Try again.');
    await expect(input).toHaveValue('  Late night  ');
    await submit.click();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', /^m:/);
    await expect(selectedPreset(popup)).toHaveText('Late night');
    await expect(presetPicker(popup)).toBeFocused();

    await open();
    await input.press('Escape');
    await expect(presetPicker(popup)).toBeFocused();
  });

  test('Save as selects the saved name when reopened', async ({ popup }) => {
    await saveAsPreset(popup, 'Late night');
    const menu = popup.getByRole('button', { name: 'Menu' });
    const saveAs = popup.getByRole('button', { name: 'Save as…' });
    const name = popup.getByRole('textbox', { name: 'Preset name' });
    await menu.click();
    await saveAs.click();
    await expect(name).toHaveValue('Late night');
    await expect(name).toBeFocused();
    await expect(name).toHaveJSProperty('selectionEnd', 'Late night'.length);
  });

  test('Init does not select a user preset with identical settings', async ({ popup }) => {
    const menu = popup.getByRole('button', { name: 'Menu' });
    const init = popup.getByRole('button', { name: 'Init settings' });
    await menu.click();
    await init.click();
    await saveAsPreset(popup, 'Neutral');
    await menu.click();
    await init.click();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', 'init');
    await menu.click();
    await expect(popup.getByRole('button', { name: 'Delete preset' })).toBeDisabled();
  });

  test('a lost player closes the preset list, disables the controls, and shows an unavailable notice', async ({
    popup,
  }) => {
    const picker = presetPicker(popup);
    const list = popup.getByRole('listbox', { name: 'Presets' });
    await picker.click();
    await expect(list).toBeVisible();
    await popup.evaluate(() => {
      chrome.tabs.sendMessage = new Proxy(chrome.tabs.sendMessage, {
        apply(target, receiver, args) {
          if (args[1]?.type === 'nightcorify:get') return Promise.reject(new Error('Test player disconnected'));
          return Reflect.apply(target, receiver, args);
        },
      });
    });
    await expect(status(popup)).toContainText('Cannot mix this tab.');
    await expect(list).toBeHidden();
    await expect(picker).toHaveAttribute('aria-expanded', 'false');
    await expect(popup.getByRole('slider', { name: 'Speed' })).toBeDisabled();
    await expect(popup.getByRole('button', { name: 'Effects' })).toBeDisabled();
  });

  test('Manage presets opens the preset manager in a tab', async ({ popup }) => {
    await popup.getByRole('button', { name: 'Menu' }).click();
    const opened = popup.context().waitForEvent('page');
    await popup.getByRole('button', { name: 'Manage presets…' }).click();
    const manager = await opened;
    await expect(manager).toHaveURL(/\/options\.html$/);
    await expect(manager.getByRole('heading', { level: 2, name: 'Your Presets', exact: true })).toBeVisible();
  });

  test('editing a user preset marks it unsaved until Save', async ({ popup }) => {
    const id = await saveAsPreset(popup, 'Late night');
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const selected = selectedPreset(popup);
    await speed.press('ArrowRight');
    await expect(presetPicker(popup)).toHaveAttribute('data-value', id);
    await expect(selected).toHaveText('Late night *');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(selected).toHaveText('Late night');
    await speed.press('ArrowRight');
    await expect(selected).toHaveText('Late night *');
    await popup.keyboard.press('ControlOrMeta+S');
    await expect(selected).toHaveText('Late night');
  });

  test('deleting the active preset removes the saved entry but keeps the mix', async ({ mediaTab, popup }) => {
    const speed = popup.getByRole('slider', { name: 'Speed' });
    await speed.press('ArrowRight');
    const editedSpeed = await speed.getAttribute('aria-valuetext');
    await saveAsPreset(popup, 'Late night');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await popup.getByRole('button', { name: 'Delete preset' }).click();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
    expect(await speed.getAttribute('aria-valuetext')).toBe(editedSpeed);

    const reopened = await reopenPopup(popup, mediaTab);
    await expectNoUserPresets(reopened);
    await expect(presetPicker(reopened)).toHaveAttribute('data-value', '');
    await expect(reopened.getByRole('slider', { name: 'Speed' })).toHaveAttribute('aria-valuetext', editedSpeed!);
  });

  test('polling the tab leaves the preset list alone', async ({ popup }) => {
    await saveAsPreset(popup, 'Late night');
    await presetPicker(popup).click();
    await expect(popup.getByRole('option', { name: 'Late night' })).toBeVisible();
    const listChanges = await popup.locator('#preset-options').evaluate(
      (list) =>
        new Promise<number>((done) => {
          let count = 0;
          const observer = new MutationObserver((records) => {
            count += records.length;
          });
          observer.observe(list, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
          });
          const send = chrome.tabs.sendMessage;
          let polls = 0;
          chrome.tabs.sendMessage = new Proxy(send, {
            apply(target, receiver, args) {
              if (args[1]?.type === 'nightcorify:get' && ++polls === 3) {
                chrome.tabs.sendMessage = send;
                count += observer.takeRecords().length;
                observer.disconnect();
                done(count);
              }
              return Reflect.apply(target, receiver, args);
            },
          });
        }),
    );
    expect(listChanges).toBe(0);
  });
});
