import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { test } from './fixtures/extension';
import { pickPreset } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

test('the expanded scope shows the live input and output and clears when collapsed', async ({ popup }) => {
  await pickPreset(popup, 'Nightcore');
  const header = popup.locator('#clipper-header');
  const input = popup.locator('#clipper-input');
  const output = popup.locator('#clipper-output');
  await header.click();
  await popup.getByRole('checkbox', { name: 'Hard Clipper on' }).check();
  await expect(input).toHaveAttribute('d', /^M/);
  await expect(output).toHaveAttribute('d', /^M/);
  await header.click();
  await expect(output).toHaveAttribute('d', '');
  await header.click();
  await expect(output).toHaveAttribute('d', /^M/);
});

test('the ceiling changes the guides and bypass preserves both clipper settings', async ({ popup }) => {
  await pickPreset(popup, 'Nightcore');
  await popup.locator('#clipper-header').click();
  const toggle = popup.getByRole('checkbox', { name: 'Hard Clipper on' });
  const drive = popup.getByRole('slider', { name: 'Hard Clipper drive' });
  const ceiling = popup.getByRole('slider', { name: 'Hard Clipper ceiling' });
  const guides = popup.locator('#clipper-guides');
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(guides).toHaveAttribute('d', /^M/);
  const initialGuides = await guides.getAttribute('d');
  assert.ok(initialGuides, 'Expected the initial clipper guide path.');
  await drive.press('End');
  await expect(guides).toHaveAttribute('d', initialGuides);
  await ceiling.press('Home');
  await expect(guides).not.toHaveAttribute('d', initialGuides);
  await toggle.uncheck();
  await toggle.check();
  await expect(drive).toHaveValue('24');
  await expect(ceiling).toHaveValue('-12');
});

test('the scope recovers from one failed read without reopening', async ({ popup }) => {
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
