import assert from 'node:assert/strict';
import { expect, type Locator, type Page } from '@playwright/test';

export const presetPicker = (popup: Page): Locator => popup.getByRole('combobox', { name: 'Preset' });
export const changePitchCheckbox = (popup: Page): Locator => popup.getByRole('checkbox', { name: 'Change pitch' });
export const selectedPreset = (popup: Page): Locator => popup.locator('#preset-label');
export async function pickPreset(popup: Page, label: string): Promise<void> {
  await presetPicker(popup).click();
  await popup.getByRole('option', { name: label, exact: true }).click();
}
export async function expectNoUserPresets(popup: Page): Promise<void> {
  const picker = presetPicker(popup);
  await picker.click();
  await expect(popup.getByRole('group', { name: 'Built-in' })).toBeVisible();
  await expect(popup.getByRole('group', { name: 'Mine' })).toHaveCount(0);
  await picker.press('Escape');
}
export const status = (popup: Page): Locator => popup.locator('#status');
export const unitOrder = (popup: Page): Promise<string[]> =>
  popup.locator('#chain > div').evaluateAll((units) => units.map((unit) => unit.id));
export const addEffectButton = (popup: Page): Locator => popup.getByRole('button', { name: 'Add effect' });
export async function addEffect(popup: Page, name: string): Promise<void> {
  await addEffectButton(popup).click();
  await popup.getByRole('group', { name: 'Effects', exact: true }).getByRole('button', { name, exact: true }).click();
  // The added unit animates in, so measuring it before then lands on moving targets.
  await popup
    .locator('#chain')
    .evaluate((chain) => Promise.all(chain.getAnimations({ subtree: true }).map((animation) => animation.finished)));
}

export async function saveAsPreset(popup: Page, name: string): Promise<string> {
  const picker = presetPicker(popup);
  const previous = await picker.getAttribute('data-value');
  await popup.getByRole('button', { name: 'Menu' }).click();
  await popup.getByRole('button', { name: 'Save as…' }).click();
  await popup.getByRole('textbox', { name: 'Preset name' }).fill(name);
  await popup.getByRole('button', { name: 'OK' }).click();
  await expect(picker).toHaveAttribute('data-value', /^m:/);
  await expect(picker).not.toHaveAttribute('data-value', previous ?? '');
  const value = await picker.getAttribute('data-value');
  assert.ok(value, 'Expected a selected preset after saving.');
  return value;
}
