import { expect } from '@playwright/test';
import { reopenPopup, test } from './fixtures/extension';
import { pickPreset, presetPicker, unitOrder } from './fixtures/popup';

const defaultOrder = ['tape-unit', 'distortion-unit', 'eq-unit', 'reverb-unit', 'clipper-unit'];
const reverbBeforeEq = ['tape-unit', 'distortion-unit', 'reverb-unit', 'eq-unit', 'clipper-unit'];
const tapeAfterDistortion = ['distortion-unit', 'tape-unit', 'eq-unit', 'reverb-unit', 'clipper-unit'];
const eqBeforeDistortion = ['tape-unit', 'eq-unit', 'distortion-unit', 'reverb-unit', 'clipper-unit'];

test.describe('effect chain order', () => {
  test('the chain starts in default signal order', async ({ popup }) => {
    await expect.poll(() => unitOrder(popup)).toEqual(defaultOrder);
  });

  test('arrow keys move a unit and keep focus on its grip', async ({ popup }) => {
    const moveReverb = popup.getByRole('button', { name: 'Move Reverb' });
    await moveReverb.press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(reverbBeforeEq);
    await expect(moveReverb).toBeFocused();
  });

  test('Hard Clipper can move before Reverb', async ({ popup }) => {
    const moveClipper = popup.getByRole('button', { name: 'Move Hard Clipper' });
    await moveClipper.press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual([...defaultOrder.slice(0, -2), 'clipper-unit', 'reverb-unit']);
  });

  test('dragging a grip moves its unit', async ({ popup }) => {
    await popup
      .getByRole('button', { name: 'Move Tape' })
      .dragTo(popup.locator('#distortion-unit'), { targetPosition: { x: 40, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(tapeAfterDistortion);
  });

  test("dragging a unit's row moves it", async ({ popup }) => {
    await popup
      .locator('#tape-header')
      .dragTo(popup.locator('#distortion-unit'), { targetPosition: { x: 120, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(tapeAfterDistortion);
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
    expect(await popup.locator('#eq-unit').evaluate((unit) => unit.getAnimations().length)).toBeGreaterThan(0);
  });

  test('a reordered chain no longer matches its preset', async ({ popup }) => {
    await pickPreset(popup, 'Nightcore');
    await popup.getByRole('button', { name: 'Move Reverb' }).press('ArrowUp');
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
  });

  test('the tab keeps the chain order when the popup reopens', async ({ mediaTab, popup }) => {
    await popup.getByRole('button', { name: 'Move Distortion' }).press('ArrowDown');
    await expect.poll(() => unitOrder(popup)).toEqual(eqBeforeDistortion);
    const reopened = await reopenPopup(popup, mediaTab);
    await expect.poll(() => unitOrder(reopened)).toEqual(eqBeforeDistortion);
  });
});
