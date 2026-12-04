import { expect } from '@playwright/test';
import { test, withoutNativeHold } from './fixtures/audio-meter';
import { playerState, toneHz } from './fixtures/extension';
import { pickPreset, status } from './fixtures/popup';

test.describe('with WebAssembly', () => {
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
    await shift.fill('-6');
    await meter.expectPeak(toneHz * 2 ** (-6 / 12));
    await expect.poll(() => playerState(mediaTab)).toEqual({ speed: 0.84, preservesPitch: true });
    await toggle.uncheck();
    await meter.expectPeak(toneHz);
  });

  test('Pitch Shift works without native cancel-and-hold automation', async ({ mediaTab, popup, meter }) => {
    await withoutNativeHold(popup, mediaTab.tabId);
    await pickPreset(popup, 'Slowed');
    await popup.getByRole('checkbox', { name: 'Pitch Shift on' }).check();
    await expect(status(popup)).toHaveAttribute('data-phase', 'live');
    await meter.expectPeak(toneHz * 0.84 * 2 ** (3 / 12));
  });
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
