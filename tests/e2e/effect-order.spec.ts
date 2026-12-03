import { expect } from '@playwright/test';
import { reopenPopup, test } from './fixtures/extension';
import { pickPreset, presetPicker, unitOrder } from './fixtures/popup';

test.describe('effect chain order', () => {
  test('the chain starts in signal order: pitch shift, tape, delay, reverb', async ({ popup }) => {
    await expect.poll(() => unitOrder(popup)).toEqual(['pitch-unit', 'tape-unit', 'delay-unit', 'reverb-unit']);
  });

  test('arrow keys move a unit and keep focus on its grip', async ({ popup }) => {
    const moveReverb = popup.getByRole('button', { name: 'Move Reverb' });
    await moveReverb.press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(['pitch-unit', 'tape-unit', 'reverb-unit', 'delay-unit']);
    await expect(moveReverb).toBeFocused();
  });

  test('dragging a grip moves its unit', async ({ popup }) => {
    await popup
      .getByRole('button', { name: 'Move Tape' })
      .dragTo(popup.locator('#delay-unit'), { targetPosition: { x: 40, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(['pitch-unit', 'delay-unit', 'tape-unit', 'reverb-unit']);
  });

  test("dragging a unit's row moves it", async ({ popup }) => {
    await popup.locator('#tape-header').dragTo(popup.locator('#delay-unit'), { targetPosition: { x: 120, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(['pitch-unit', 'delay-unit', 'tape-unit', 'reverb-unit']);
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
    expect(await unitOrder(popup)).toEqual(['pitch-unit', 'tape-unit', 'delay-unit', 'reverb-unit']);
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
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(['pitch-unit', 'tape-unit', 'reverb-unit', 'delay-unit']);
    const reopened = await reopenPopup(popup, mediaTab);
    await expect.poll(() => unitOrder(reopened)).toEqual(['pitch-unit', 'tape-unit', 'reverb-unit', 'delay-unit']);
  });
});
