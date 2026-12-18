import { expect } from '@playwright/test';
import { test } from './fixtures/extension';
import { addEffect, pickPreset } from './fixtures/popup';

test('the reverb rings grow with the decay and fade out when bypassed', async ({ popup }) => {
  await pickPreset(popup, 'Nightcore');
  await addEffect(popup, 'Reverb');
  const rings = popup.locator('#reverb-1-rings rect[stroke]');
  await popup.getByRole('slider', { name: 'Reverb decay' }).press('Home');
  await expect(rings).toHaveCount(2);
  await popup.getByRole('slider', { name: 'Reverb decay' }).press('End');
  await expect(rings).toHaveCount(6);
  await popup.getByRole('checkbox', { name: 'Reverb on' }).uncheck();
  await expect(rings.first()).toHaveAttribute('opacity', '0');
});
