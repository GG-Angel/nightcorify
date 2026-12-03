import { expect } from '@playwright/test';
import { initSettings } from '../../src/mix/settings';
import { reopenPopup, test } from './fixtures/extension';
import { pickPreset, presetPicker, saveAsPreset, status, unitOrder } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

test.describe('Firefox-targeted build', () => {
  test.use({ extensionTarget: 'firefox' });

  test('hides Pitch Shift and keeps it in saved presets after reordering', async ({ mediaTab, popup }) => {
    const stored = { ...initSettings, pitchShift: -3, chain: ['tape', 'delay', 'pitch', 'reverb'] };
    await popup.evaluate((settings) => chrome.storage.local.set({ presets: { 'Shifted mix': settings } }), stored);

    const reopened = await reopenPopup(popup, mediaTab);
    await pickPreset(reopened, 'Shifted mix');
    await expect(status(reopened)).toHaveText('Live.');
    await expect(reopened.locator('#pitch-unit')).toHaveCount(0);
    await expect(reopened.getByRole('checkbox', { name: 'Preserve pitch' })).toBeVisible();
    await reopened.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await expect.poll(() => unitOrder(reopened)).toEqual(['tape-unit', 'distortion-unit', 'reverb-unit', 'delay-unit']);
    await reopened
      .getByRole('button', { name: 'Move Tape' })
      .dragTo(reopened.locator('#reverb-unit'), { targetPosition: { x: 40, y: 22 } });
    await expect.poll(() => unitOrder(reopened)).toEqual(['distortion-unit', 'reverb-unit', 'tape-unit', 'delay-unit']);

    await saveAsPreset(reopened, 'Reordered mix');
    const { presets } = await reopened.evaluate(() => chrome.storage.local.get('presets'));
    expect(presets).toMatchObject({
      'Reordered mix': { pitchShift: -3, chain: ['distortion', 'reverb', 'tape', 'pitch', 'delay'] },
    });
  });
});

const defaultOrder = ['pitch-unit', 'tape-unit', 'distortion-unit', 'delay-unit', 'reverb-unit'];
const reverbBeforeDelay = ['pitch-unit', 'tape-unit', 'distortion-unit', 'reverb-unit', 'delay-unit'];
const tapeAfterDelay = ['pitch-unit', 'distortion-unit', 'delay-unit', 'tape-unit', 'reverb-unit'];

test.describe('effect chain order', () => {
  test('the chain starts in default signal order', async ({ popup }) => {
    await expect.poll(() => unitOrder(popup)).toEqual(defaultOrder);
  });

  test('arrow keys move a unit and keep focus on its grip', async ({ popup }) => {
    const moveReverb = popup.getByRole('button', { name: 'Move Reverb' });
    await moveReverb.press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(reverbBeforeDelay);
    await expect(moveReverb).toBeFocused();
  });

  test('dragging a grip moves its unit', async ({ popup }) => {
    await popup
      .getByRole('button', { name: 'Move Tape' })
      .dragTo(popup.locator('#delay-unit'), { targetPosition: { x: 40, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(tapeAfterDelay);
  });

  test("dragging a unit's row moves it", async ({ popup }) => {
    await popup.locator('#tape-header').dragTo(popup.locator('#delay-unit'), { targetPosition: { x: 120, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(tapeAfterDelay);
  });

  test("a short drag on a unit's row doesn't fold it open", async ({ popup }) => {
    const box = await popup.locator('#tape-header').boundingBox();
    if (!box) throw new Error('Missing tape header.');
    await popup.mouse.move(box.x + box.width / 2, box.y + 4);
    await popup.mouse.down();
    await popup.mouse.move(box.x + box.width / 2, box.y + 12);
    await popup.mouse.up();
    await expect(popup.locator('#tape-unit details')).not.toHaveAttribute('open');
  });

  test("clicking a unit's row still folds it open", async ({ popup }) => {
    await popup.locator('#tape-header').click();
    await expect(popup.locator('#tape-unit details')).toHaveAttribute('open');
    expect(await unitOrder(popup)).toEqual(defaultOrder);
  });

  test('reordering animates the units that move', async ({ popup }) => {
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    expect(await popup.locator('#delay-unit').evaluate((unit) => unit.getAnimations().length)).toBeGreaterThan(0);
  });

  test('a reordered chain no longer matches its preset', async ({ popup }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await expect(presetPicker(popup)).toHaveValue('');
  });

  test('the tab keeps the chain order when the popup reopens', async ({ mediaTab, popup }) => {
    await popup.getByRole('button', { name: 'Move Distortion' }).press('ArrowDown');
    const reordered = ['pitch-unit', 'tape-unit', 'delay-unit', 'distortion-unit', 'reverb-unit'];
    await expect.poll(() => unitOrder(popup)).toEqual(reordered);
    const reopened = await reopenPopup(popup, mediaTab);
    await expect.poll(() => unitOrder(reopened)).toEqual(reordered);
  });
});
