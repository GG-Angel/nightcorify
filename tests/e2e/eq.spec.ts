import { expect } from '@playwright/test';
import { eqCoefficients, eqMagnitudeDb } from '../../src/model/eq-response';
import { test } from './fixtures/audio-meter';
import { toneHz } from './fixtures/extension';
import { pickPreset, status, unitOrder } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

test('dragging a band updates the graph and exact fields without reordering the chain', async ({ popup }) => {
  await popup.locator('#eq-header').click();
  const order = await unitOrder(popup);
  const graph = popup.getByRole('group', { name: 'EQ frequency response' });
  const mid = graph.getByRole('button', { name: /Mid bell/ });
  const plot = (await graph.boundingBox())!;
  const center = (await mid.boundingBox())!;
  expect(plot.x + plot.width).toBeLessThanOrEqual(354);
  const curve = popup.locator('#eq-response');
  const flat = await curve.getAttribute('d');
  await popup.mouse.move(center.x + center.width / 2, center.y + center.height / 2);
  await popup.mouse.down();
  await popup.mouse.move(plot.x + plot.width - 1, plot.y + 1, { steps: 6 });
  await popup.mouse.up();
  await expect(popup.getByRole('spinbutton', { name: 'Freq (Hz)' })).toHaveValue('20000');
  await expect(popup.getByRole('spinbutton', { name: 'Gain (dB)' })).toHaveValue('12');
  await expect(popup.getByRole('spinbutton', { name: 'Q', exact: true })).toHaveValue('1');
  await expect(curve).not.toHaveAttribute('d', flat!);
  expect(await unitOrder(popup)).toEqual(order);
  await graph.getByRole('button', { name: /High shelf/ }).press('Enter');
  await expect(popup.getByRole('spinbutton', { name: 'Slope' })).toHaveValue('1');
  await popup.getByRole('button', { name: 'Reset to flat' }).click();
  await expect(curve).toHaveAttribute('d', flat!);
});

test('EQ boosts and cuts the routed tone by the configured response and keeps its settings on bypass', async ({
  popup,
  meter,
}) => {
  await pickPreset(popup, 'Nightcore');
  const frequency = toneHz * 1.26;
  await popup.locator('#eq-header').click();
  const toggle = popup.getByRole('checkbox', { name: 'EQ on' });
  await toggle.check();
  await expect(status(popup)).toHaveText('Live.');
  await meter.expectPeak(frequency);
  const steady = (await meter.read())!.time + 0.25;
  await expect.poll(async () => (await meter.read())?.time ?? 0).toBeGreaterThan(steady);
  const dry = (await meter.read())!.rms;
  await toggle.uncheck();
  const gain = popup.getByRole('spinbutton', { name: 'Gain (dB)' });
  const gainAtTone = async () => 20 * Math.log10(((await meter.read())?.rms ?? 0) / dry);
  await popup.getByRole('button', { name: 'High shelf', exact: true }).click();
  const cutoff = popup.getByRole('spinbutton', { name: 'Freq (Hz)' });
  await cutoff.fill('400');
  await cutoff.press('Tab');
  const handle = popup
    .getByRole('group', { name: 'EQ frequency response' })
    .getByRole('button', { name: /High shelf/ });
  for (const level of [6, -6]) {
    await gain.fill(String(level));
    await gain.press('Tab');
    await expect(handle).toHaveAttribute('aria-label', `Select High shelf, 400 Hz, ${level} dB`);
    await toggle.check();
    await expect(status(popup)).toHaveText('Live.');
    const expected = eqMagnitudeDb(eqCoefficients('high', [400, level, 1], 48000), frequency, 48000);
    await expect.poll(async () => Math.abs((await gainAtTone()) - expected)).toBeLessThan(0.6);
  }
  await toggle.uncheck();
  await expect.poll(async () => Math.abs(await gainAtTone())).toBeLessThan(0.5);
  await expect(gain).toHaveValue('-6');
  await toggle.check();
  await expect.poll(gainAtTone).toBeLessThan(-3);
});

test('an EQ filter creation failure leaves the other effects active', async ({ mediaTab, popup, meter }) => {
  await pickPreset(popup, 'Slowed');
  await meter.expectPeak(toneHz * 0.84);
  await popup.evaluate(async (tabId) => {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        Object.defineProperty(AudioContext.prototype, 'createIIRFilter', {
          value: () => {
            throw new Error('Test filter failure');
          },
        });
      },
    });
  }, mediaTab.tabId);
  await popup.locator('#eq-header').click();
  const gain = popup.getByRole('spinbutton', { name: 'Gain (dB)' });
  await gain.fill('6');
  await gain.press('Tab');
  const toggle = popup.getByRole('checkbox', { name: 'EQ on' });
  await toggle.check();
  await expect(status(popup)).toContainText('EQ unavailable');
  await expect(popup.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
  await meter.expectPeak(toneHz * 0.84);
  await toggle.uncheck();
  await expect(status(popup)).toHaveText('Live.');
});
