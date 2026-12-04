import { expect } from '@playwright/test';
import { test, withoutNativeHold } from './fixtures/audio-meter';
import { playerState, siteSpeed, toneHz } from './fixtures/extension';
import { pickPreset, status } from './fixtures/popup';

test('switching presets applies each preset pitch to the playing media', async ({ popup, meter }) => {
  for (const [preset, speed] of [
    ['Slowed', 0.84],
    ['Nostalgic', 0.89],
    ['Nightcore', 1.26],
  ] as const) {
    await pickPreset(popup, preset);
    await meter.expectPeak(toneHz * speed);
  }
});

test('Preserve pitch restores the original tone without changing speed or disabling effects', async ({
  mediaTab,
  popup,
  meter,
}) => {
  const preserve = popup.getByRole('checkbox', { name: 'Preserve pitch' });
  const resultingPitch = popup.getByRole('status', { name: 'Resulting pitch' });
  await pickPreset(popup, 'Slowed');
  await expect(resultingPitch).toHaveText('-3 st');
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

test('reverb works without native cancel-and-hold automation', async ({ mediaTab, popup, meter }) => {
  await withoutNativeHold(popup, mediaTab.tabId);
  await pickPreset(popup, 'Nostalgic');
  const reverb = popup.getByRole('checkbox', { name: 'Reverb on' });
  await reverb.uncheck();
  await reverb.check();
  await expect(status(popup)).toHaveAttribute('data-phase', 'live');
  await meter.expectPeak(toneHz * 0.89);
});

test('turning effects off plays the dry tone at the site speed and pitch', async ({ mediaTab, popup, meter }) => {
  await pickPreset(popup, 'Nostalgic');
  await expect(status(popup)).toHaveAttribute('data-phase', 'live');
  await popup.getByRole('button', { name: 'Effects' }).click();
  await expect(mediaTab.page.locator('audio')).toHaveJSProperty('playbackRate', siteSpeed);
  await meter.expectPeak(toneHz);
});
