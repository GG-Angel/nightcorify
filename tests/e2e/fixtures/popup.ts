import { expect, type Page } from '@playwright/test';

export const presetPicker = (popup: Page) => popup.getByRole('combobox', { name: 'Preset' });
export const pickPreset = (popup: Page, label: string) => presetPicker(popup).selectOption({ label });
export const status = (popup: Page) => popup.locator('#status');
export const unitOrder = (popup: Page) =>
  popup.locator('#chain > div').evaluateAll((units) => units.map((unit) => unit.id));

export async function saveAsPreset(popup: Page, name: string) {
  await popup.getByRole('button', { name: 'Menu' }).click();
  await popup.getByRole('button', { name: 'Save as…' }).click();
  await popup.getByRole('textbox', { name: 'Preset name' }).fill(name);
  await popup.getByRole('button', { name: 'OK' }).click();
  await expect(presetPicker(popup)).toHaveValue(`m:${name}`);
}
