import { expect, type Page } from '@playwright/test';
import { playerState, reopenPopup, siteSpeed, test } from './fixtures/extension';
import { pickPreset, presetPicker, saveAsPreset, status, unitOrder } from './fixtures/popup';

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
    for (const effect of ['tape', 'distortion', 'delay', 'reverb', 'pitch'])
      await expect(popup.locator(`#${effect}-summary`)).toHaveText('off');
    await expect
      .poll(() => unitOrder(popup))
      .toEqual(['pitch-unit', 'tape-unit', 'distortion-unit', 'delay-unit', 'reverb-unit']);
    await expect(presetPicker(popup)).toHaveValue('init');
    await expect(popup.locator('#preset-label')).toHaveText('Init');
    await popup.getByRole('button', { name: 'Menu' }).click();
    await expect(popup.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await popup.keyboard.press('Escape');
    await popup.getByRole('slider', { name: 'Speed' }).press('ArrowRight');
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
    const speed = popup.getByRole('slider', { name: 'Speed' });
    const selected = presetPicker(popup).locator('option:checked');
    await speed.press('ArrowRight');
    await expect(presetPicker(popup)).toHaveValue('m:Late night');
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
    await expect(presetPicker(popup)).toHaveValue('');
    expect(await speed.getAttribute('aria-valuetext')).toBe(editedSpeed);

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
