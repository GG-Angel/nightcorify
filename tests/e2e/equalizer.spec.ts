import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { test } from './fixtures/audio-meter';
import { toneHz } from './fixtures/extension';
import { pickPreset, status, unitOrder } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

const equalizerChunk = /\/chunks\/EqualizerEditor-[^/]+\.js$/;

test('dragging a band updates the graph and exact fields without reordering the chain', async ({ popup }) => {
  await popup.locator('#eq-header').click();
  const order = await unitOrder(popup);
  const graph = popup.getByRole('img', { name: 'EQ frequency response' });
  const mid = graph.locator('[data-band="mid"]');
  const plot = await graph.boundingBox();
  const center = await mid.boundingBox();
  assert.ok(plot && center, 'Expected a visible EQ plot and mid-band handle.');
  expect(plot.x + plot.width).toBeLessThanOrEqual(354);
  const curve = popup.locator('#eq-response');
  const flat = await curve.getAttribute('d');
  assert.ok(flat, 'Expected the flat EQ response path.');
  await popup.mouse.move(center.x + center.width / 2, center.y + center.height / 2);
  await popup.mouse.down();
  await popup.mouse.move(plot.x + plot.width - 1, plot.y + 1, { steps: 6 });
  await popup.mouse.up();
  await expect(popup.getByRole('spinbutton', { name: 'Freq (Hz)' })).toHaveValue('20000');
  await expect(popup.getByRole('spinbutton', { name: 'Gain (dB)' })).toHaveValue('12');
  await expect(popup.getByRole('spinbutton', { name: 'Q', exact: true })).toHaveValue('1');
  await expect(curve).not.toHaveAttribute('d', flat);
  expect(await unitOrder(popup)).toEqual(order);
  await popup.getByRole('button', { name: 'High shelf' }).press('Enter');
  await expect(popup.getByRole('spinbutton', { name: 'Slope' })).toHaveValue('1');
  await popup.getByRole('button', { name: 'Reset to flat' }).click();
  await expect(curve).toHaveAttribute('d', flat);
});

test('EQ loads on first open and keeps its settings and selected band', async ({ popup }) => {
  const cdp = await popup.context().newCDPSession(popup);
  let loads = 0;
  cdp.on('Debugger.scriptParsed', ({ url }) => {
    if (equalizerChunk.test(url)) loads++;
  });
  await cdp.send('Debugger.enable');

  await pickPreset(popup, 'Nightcore');
  const header = popup.locator('#eq-header');
  await expect(popup.locator('#eq-graph')).toHaveCount(0);
  expect(loads).toBe(0);
  await header.click();
  const toggle = popup.getByRole('checkbox', { name: 'EQ on' });
  const gain = popup.getByRole('spinbutton', { name: 'Gain (dB)' });
  const high = popup.getByRole('button', { name: 'High shelf', exact: true });
  await high.click();
  await expect.poll(() => loads).toBe(1);
  const cutoff = popup.getByRole('spinbutton', { name: 'Freq (Hz)' });
  await cutoff.fill('400');
  await cutoff.press('Tab');
  await gain.fill('-6');
  await gain.press('Tab');
  await toggle.check();
  await expect(status(popup)).toHaveAttribute('data-phase', 'live');
  await toggle.uncheck();
  await toggle.check();
  await expect(gain).toHaveValue('-6');
  await expect(cutoff).toHaveValue('400');
  await header.click();
  await expect(high).toBeHidden();
  await header.click();
  await expect(high).toHaveAttribute('aria-pressed', 'true');
  await expect(cutoff).toHaveValue('400');
  expect(loads).toBe(1);
  await cdp.detach();
});

test('an EQ controls load failure leaves the rest of the popup usable', async ({ popup }) => {
  await popup.evaluate(() => {
    const policy = document.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "script-src 'none'";
    document.head.append(policy);
  });
  await popup.locator('#eq-header').click();
  await expect(popup.locator('#eq-unit').getByRole('alert')).toBeVisible();
  await expect(popup.getByRole('slider', { name: 'Speed' })).toBeEnabled();
});

test('the EQ graph keeps the player sample rate after power is turned off', async ({ popup }) => {
  await popup.locator('#eq-header').click();
  const graph = popup.locator('#eq-response');
  const fallback = await graph.getAttribute('d');
  assert.ok(fallback, 'Expected the fallback EQ response path.');
  await popup.evaluate(() => {
    chrome.tabs.sendMessage = new Proxy(chrome.tabs.sendMessage, {
      apply(target, receiver, args) {
        return Reflect.apply(target, receiver, args).then((state: { phase: string; settings: { speed: number } }) => ({
          ...state,
          actual: state.phase === 'off' ? undefined : { speed: state.settings.speed, sampleRate: 32000 },
        }));
      },
    });
  });
  const power = popup.getByRole('button', { name: 'Effects' });
  await power.click();
  await expect(graph).not.toHaveAttribute('d', fallback);
  const atPlayerRate = await graph.getAttribute('d');
  assert.ok(atPlayerRate, 'Expected the EQ response path at the player sample rate.');
  await power.click();
  await expect(status(popup)).toHaveAttribute('data-phase', 'off');
  await expect(graph).toHaveAttribute('d', atPlayerRate);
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
  await expect(status(popup)).toHaveAttribute('data-phase', 'eq-error');
  await expect(popup.getByRole('checkbox', { name: 'Reverb on' })).toBeChecked();
  await meter.expectPeak(toneHz * 0.84);
  await toggle.uncheck();
  await expect(status(popup)).toHaveAttribute('data-phase', 'live');
});
