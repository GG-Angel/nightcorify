import { expect } from '@playwright/test';
import { reopenPopup, test } from './fixtures/extension';
import { addEffect, addEffectButton, pickPreset, presetPicker, unitOrder } from './fixtures/popup';

const defaultOrder = ['tape-1-unit', 'distortion-1-unit', 'eq-1-unit', 'reverb-1-unit', 'clipper-1-unit'];
const reverbBeforeEq = ['tape-1-unit', 'distortion-1-unit', 'reverb-1-unit', 'eq-1-unit', 'clipper-1-unit'];
const tapeAfterDistortion = ['distortion-1-unit', 'tape-1-unit', 'eq-1-unit', 'reverb-1-unit', 'clipper-1-unit'];
const eqBeforeDistortion = ['tape-1-unit', 'eq-1-unit', 'distortion-1-unit', 'reverb-1-unit', 'clipper-1-unit'];

test.describe('adding and removing effects', () => {
  test('the chain starts empty with only the Add button', async ({ popup }) => {
    await expect(popup.locator('#chain > div')).toHaveCount(0);
    await expect(addEffectButton(popup)).toBeVisible();
  });

  test('the effect types float above the Add button and close on Escape', async ({ popup }) => {
    await addEffectButton(popup).click();
    const list = popup.getByRole('group', { name: 'Effects', exact: true });
    await expect(list).toBeVisible();
    const [listBox, buttonBox] = await Promise.all([list.boundingBox(), addEffectButton(popup).boundingBox()]);
    expect((listBox?.y ?? 0) + (listBox?.height ?? 0)).toBeLessThanOrEqual(buttonBox?.y ?? 0);
    await popup.keyboard.press('Escape');
    await expect(list).toBeHidden();
  });

  test('an added unit goes to the end, on, open and focused', async ({ popup }) => {
    await addEffect(popup, 'Reverb');
    await addEffect(popup, 'Tape');
    await expect.poll(() => unitOrder(popup)).toEqual(['reverb-1-unit', 'tape-1-unit']);
    await expect(popup.getByRole('checkbox', { name: 'Tape on' })).toBeChecked();
    await expect(popup.locator('#tape-1-unit details')).toHaveAttribute('open');
    await expect(popup.locator('#reverb-1-unit details')).toHaveAttribute('open');
    await expect(popup.locator('#tape-1-header')).toBeFocused();
    await expect(popup.getByRole('group', { name: 'Effects', exact: true })).toHaveCount(0);
  });

  test('copies of an effect are numbered by position', async ({ popup }) => {
    await addEffect(popup, 'Distortion');
    await addEffect(popup, 'Distortion');
    await expect(popup.locator('#distortion-2-header')).toContainText('Distortion 2');
    await expect(popup.getByRole('slider', { name: 'Distortion 2 mix' })).toBeVisible();
    await popup.getByRole('button', { name: 'Move Distortion 2', exact: true }).press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(['distortion-2-unit', 'distortion-1-unit']);
    await expect(popup.locator('#distortion-1-header')).toContainText('Distortion 2');
    await expect(popup.locator('#distortion-2-header')).not.toContainText('Distortion 2');
  });

  test('removing a unit moves focus to the next unit, or to Add after the last', async ({ popup }) => {
    await pickPreset(popup, 'Nostalgic');
    await popup.getByRole('button', { name: 'Remove Tape' }).click();
    await expect.poll(() => unitOrder(popup)).toEqual(['reverb-1-unit']);
    await expect(popup.getByRole('button', { name: 'Remove Reverb' })).toBeFocused();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
    await popup.getByRole('button', { name: 'Remove Reverb' }).press('Enter');
    await expect(popup.locator('#chain > div')).toHaveCount(0);
    await expect(addEffectButton(popup)).toBeFocused();
  });

  test('the Add button is hidden while the chain holds 8 units', async ({ popup }) => {
    for (const name of ['Tape', 'Distortion', 'EQ', 'Reverb', 'Hard Clipper', 'Tape', 'EQ', 'Reverb'])
      await addEffect(popup, name);
    await expect(popup.locator('#chain > div')).toHaveCount(8);
    await expect(addEffectButton(popup)).toBeHidden();
    await popup.getByRole('button', { name: 'Remove Reverb 2' }).click();
    await expect(addEffectButton(popup)).toBeFocused();
  });
});

test.describe('effect chain order', () => {
  test.beforeEach(async ({ popup }) => {
    for (const name of ['Tape', 'Distortion', 'EQ', 'Reverb', 'Hard Clipper']) await addEffect(popup, name);
    await expect.poll(() => unitOrder(popup)).toEqual(defaultOrder);
    for (const unit of defaultOrder) await popup.locator(`#${unit} summary`).click();
    await popup
      .locator('#chain')
      .evaluate((chain) => Promise.all(chain.getAnimations({ subtree: true }).map((animation) => animation.finished)));
  });

  test('arrow keys move a unit and keep focus on its grip', async ({ popup }) => {
    const moveReverb = popup.getByRole('button', { name: 'Move Reverb', exact: true });
    await moveReverb.press('ArrowUp');
    await expect.poll(() => unitOrder(popup)).toEqual(reverbBeforeEq);
    await expect(moveReverb).toBeFocused();
  });

  test('Hard Clipper can move before Reverb', async ({ popup }) => {
    const moveClipper = popup.getByRole('button', { name: 'Move Hard Clipper', exact: true });
    await moveClipper.press('ArrowUp');
    await expect
      .poll(() => unitOrder(popup))
      .toEqual([...defaultOrder.slice(0, -2), 'clipper-1-unit', 'reverb-1-unit']);
  });

  test('dragging a grip moves its unit', async ({ popup }) => {
    await popup
      .getByRole('button', { name: 'Move Tape', exact: true })
      .dragTo(popup.locator('#distortion-1-unit'), { targetPosition: { x: 40, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(tapeAfterDistortion);
  });

  test("dragging a unit's row moves it", async ({ popup }) => {
    await popup
      .locator('#tape-1-header')
      .dragTo(popup.locator('#distortion-1-unit'), { targetPosition: { x: 120, y: 22 } });
    await expect.poll(() => unitOrder(popup)).toEqual(tapeAfterDistortion);
  });

  test("a short drag on a unit's row doesn't fold it open", async ({ popup }) => {
    const box = await popup.locator('#tape-1-header').boundingBox();
    if (!box) throw new Error('Missing tape header.');
    await popup.mouse.move(box.x + box.width / 2, box.y + 4);
    await popup.mouse.down();
    await popup.mouse.move(box.x + box.width / 2, box.y + 12);
    await popup.mouse.up();
    await expect(popup.locator('#tape-1-unit details')).not.toHaveAttribute('open');
  });

  test("clicking a unit's row still folds it open", async ({ popup }) => {
    await popup.locator('#tape-1-header').click();
    await expect(popup.locator('#tape-1-unit details')).toHaveAttribute('open');
    expect(await unitOrder(popup)).toEqual(defaultOrder);
  });

  test('reordering animates the units that move', async ({ popup }) => {
    await popup.getByRole('button', { name: 'Move Reverb', exact: true }).press('ArrowUp');
    expect(await popup.locator('#eq-1-unit').evaluate((unit) => unit.getAnimations().length)).toBeGreaterThan(0);
  });

  test('a reordered chain no longer matches its preset', async ({ popup }) => {
    await pickPreset(popup, 'Nostalgic');
    await popup.getByRole('button', { name: 'Move Reverb', exact: true }).press('ArrowUp');
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
  });

  test('the tab keeps the chain order when the popup reopens', async ({ mediaTab, popup }) => {
    await popup.getByRole('button', { name: 'Move Distortion', exact: true }).press('ArrowDown');
    await expect.poll(() => unitOrder(popup)).toEqual(eqBeforeDistortion);
    const reopened = await reopenPopup(popup, mediaTab);
    await expect.poll(() => unitOrder(reopened)).toEqual(eqBeforeDistortion);
  });
});
