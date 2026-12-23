import { readFile } from 'node:fs/promises';
import { builtInSkins, cassetteSkin as cassette } from '@nightcorify/formats/skins/built-in-skins';
import { expect, type Page } from '@playwright/test';
import { test as extensionTest } from './fixtures/extension';

declare const chrome: typeof import('wxt/browser').browser;

const ramune = builtInSkins.find(({ id }) => id === 'ramune');
if (!ramune) {
  throw new Error('Missing the Ramune skin.');
}

const pixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const neonId = '6f1c1a52-6d1e-4d5c-9a51-2b8e5b1f0c11';

const test = extensionTest.extend<{ skins: Page }>({
  skins: async ({ mediaTab }, use) => {
    const page = await mediaTab.page.context().newPage();
    await page.goto(mediaTab.popupUrl.replace(/popup\.html$/, 'options.html#/skins'));
    await expect(page.getByRole('button', { name: 'New skin' })).toBeEnabled();
    await use(page);
  },
});

const deskColor = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--color-desk'));

const stored = (page: Page) =>
  page.evaluate(async () => {
    const items = await chrome.storage.local.get<{
      scheme?: string;
      customSkins?: Array<{ id: string; name: string; colors: Record<string, string>; banner?: string }>;
    }>(['scheme', 'customSkins']);
    return { active: items.scheme, custom: items.customSkins ?? [] };
  });

const card = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function chooseFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^(Choose|Change) file…$/ }).click();
  await (await chooser).setFiles(file);
}

const skinFile = (name: string, contents: unknown) => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(contents)),
});

async function leaveWithUnsavedChanges(page: Page) {
  await page.getByRole('button', { name: 'New skin' }).click();
  await page.getByLabel('desk', { exact: true }).fill('#123456');
  await page.getByRole('link', { name: 'Presets', exact: true }).click();

  const dialog = page.getByRole('alertdialog', { name: 'Unsaved changes' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('skin manager', () => {
  test('chooses a skin from the grid and recolors the page', async ({ skins }) => {
    await card(skins, 'Ramune').click();
    await expect(card(skins, 'Ramune')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(skins, 'Cassette')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => deskColor(skins)).toBe(ramune.colors.desk);
    expect((await stored(skins)).active).toBe(ramune.id);
  });

  test('copies a skin, previews the draft colors and saves it', async ({ skins }) => {
    await skins.getByRole('button', { name: 'New skin' }).click();
    await expect(skins.getByRole('heading', { name: 'Edit “Cassette 2”' })).toBeFocused();
    await skins.getByLabel('desk', { exact: true }).fill('#123456');
    await expect.poll(() => deskColor(skins)).toBe('#123456');

    await skins.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await stored(skins)).custom.map(({ name }) => name)).toEqual(['Cassette 2']);
    expect((await stored(skins)).custom[0]?.colors.desk).toBe('#123456');

    await skins.getByRole('button', { name: '← Skins' }).click();
    await expect(card(skins, 'Cassette 2')).toBeFocused();
    await expect.poll(() => deskColor(skins)).toBe(cassette.colors.desk);
    expect((await stored(skins)).active).toBeUndefined();
  });

  test('keeps editing when leaving with unsaved changes is cancelled', async ({ skins }) => {
    const dialog = await leaveWithUnsavedChanges(skins);
    await dialog.getByRole('button', { name: 'Keep editing' }).click();

    await expect(dialog).toBeHidden();
    await expect(skins).toHaveURL(/#\/skins\/copy\/cassette$/);
  });

  test('discards unsaved changes when leaving', async ({ skins }) => {
    const dialog = await leaveWithUnsavedChanges(skins);
    await dialog.getByRole('button', { name: 'Discard', exact: true }).click();

    await expect(skins).toHaveURL(/#\/preset-manager$/);
    await expect.poll(() => deskColor(skins)).toBe(cassette.colors.desk);
    expect((await stored(skins)).custom).toEqual([]);
  });

  test('leaves an unchanged copy without asking', async ({ skins }) => {
    await skins.getByRole('button', { name: 'New skin' }).click();
    await skins.getByRole('button', { name: '← Skins' }).click();
    await expect(skins.getByRole('button', { name: 'New skin' })).toBeFocused();
    expect((await stored(skins)).custom).toEqual([]);
  });

  test('puts the edited skin in the url so back and forward move between grid and editor', async ({ skins }) => {
    await skins.getByRole('button', { name: 'New skin' }).click();
    await expect(skins).toHaveURL(/#\/skins\/copy\/cassette$/);
    await skins.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(async () => (await stored(skins)).custom.length).toBe(1);
    const { id } = (await stored(skins)).custom[0] ?? { id: '' };
    await expect(skins).toHaveURL(new RegExp(`#/skins/edit/${id}$`));

    await skins.goBack();
    await expect(skins).toHaveURL(/#\/skins$/);
    await expect(card(skins, 'Cassette 2')).toBeVisible();

    await skins.goForward();
    await expect(skins.getByRole('heading', { name: 'Edit “Cassette 2”' })).toBeVisible();
    expect((await stored(skins)).custom).toHaveLength(1);
  });

  test('asks before going back with unsaved changes', async ({ skins }) => {
    await skins.getByRole('button', { name: 'New skin' }).click();
    await skins.getByLabel('desk', { exact: true }).fill('#123456');
    await skins.goBack();

    const dialog = skins.getByRole('alertdialog', { name: 'Unsaved changes' });
    await expect(dialog).toBeVisible();
    await expect(skins).toHaveURL(/#\/skins\/copy\/cassette$/);
    await dialog.getByRole('button', { name: 'Discard', exact: true }).click();

    await expect(skins).toHaveURL(/#\/skins$/);
    await expect(skins.getByRole('button', { name: 'New skin' })).toBeVisible();
    expect((await stored(skins)).custom).toEqual([]);
  });

  test('imports skins from a file and rejects a damaged file', async ({ skins }) => {
    const neon = { name: 'Neon arcade', colors: { ...cassette.colors, desk: '#00ff99' } };
    await skins.getByRole('button', { name: 'Import…' }).click();
    const dialog = skins.getByRole('dialog', { name: 'Import skins' });

    await chooseFile(skins, skinFile('broken.json', { version: 1, skins: [neon, { name: 'Ramune', colors: {} }] }));
    await expect(dialog.getByRole('alert')).toHaveText('“broken.json” has a damaged skin.');

    await chooseFile(
      skins,
      skinFile('pack.json', { version: 1, skins: [neon, { name: 'Ramune', colors: ramune.colors }] }),
    );
    await expect(dialog.getByText('Exists', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Import 2 skins' }).click();
    await expect(dialog).toBeHidden();
    await expect(skins.getByText('Imported 2 skins.')).toBeVisible();
    await expect(card(skins, 'Neon arcade')).toBeVisible();
    await expect(card(skins, 'Ramune 2')).toBeVisible();
    expect((await stored(skins)).custom.map(({ name, colors }) => [name, colors.desk])).toEqual([
      ['Neon arcade', '#00ff99'],
      ['Ramune 2', ramune.colors.desk],
    ]);
  });

  test('exports a skin with its cover', async ({ skins }) => {
    await skins.getByRole('button', { name: 'New skin' }).click();
    await skins.getByRole('tab', { name: 'Images' }).click();
    const coverField = skins.getByRole('group', { name: 'Cover' });
    const chooser = skins.waitForEvent('filechooser');
    await coverField.getByRole('button', { name: 'Choose image…' }).click();
    await (await chooser).setFiles({ name: 'cover.png', mimeType: 'image/png', buffer: pixelPng });
    const downloadReady = skins.waitForEvent('download');
    await skins.getByRole('button', { name: 'More actions' }).click();
    await skins.getByRole('button', { name: 'Export', exact: true }).click();
    const download = await downloadReady;
    expect(download.suggestedFilename()).toBe('Cassette 2.json');
    const file = JSON.parse(await readFile(await download.path(), 'utf8'));
    expect(file).toEqual({
      version: 1,
      skins: [
        { name: 'Cassette 2', colors: cassette.colors, cover: `data:image/png;base64,${pixelPng.toString('base64')}` },
      ],
    });
  });

  test('deletes the active custom skin and goes back to Cassette', async ({ skins }) => {
    await skins.evaluate(
      ([id, colors]) => chrome.storage.local.set({ scheme: id, customSkins: [{ id, name: 'Neon', colors }] }),
      [neonId, { ...cassette.colors, desk: '#00ff99' }] as const,
    );
    await expect.poll(() => deskColor(skins)).toBe('#00ff99');
    await skins.getByRole('button', { name: 'Edit Neon' }).click();
    await skins.getByRole('button', { name: 'More actions' }).click();
    await skins.getByRole('button', { name: 'Delete…' }).click();
    const dialog = skins.getByRole('alertdialog', { name: 'Delete skin' });
    await expect(dialog).toContainText('Cassette becomes your active skin.');
    await dialog.getByRole('button', { name: 'Delete skin' }).click();
    await expect(skins.getByText('Deleted “Neon”.')).toBeVisible();
    await expect.poll(() => deskColor(skins)).toBe(cassette.colors.desk);
    await expect(card(skins, 'Cassette')).toHaveAttribute('aria-pressed', 'true');
    expect((await stored(skins)).custom).toEqual([]);
  });

  test('disables adding skins at the limit', async ({ skins }) => {
    await skins.evaluate(
      ([colors]) =>
        chrome.storage.local.set({
          customSkins: Array.from({ length: 50 }, (_, index) => ({
            id: crypto.randomUUID(),
            name: `Skin ${index + 1}`,
            colors,
          })),
        }),
      [cassette.colors] as const,
    );
    await expect(skins.getByText('50 of 50')).toBeVisible();
    await expect(skins.getByRole('button', { name: 'New skin' })).toBeDisabled();
    await expect(skins.getByRole('button', { name: 'Import…' })).toBeDisabled();
    await expect(skins.getByRole('button', { name: 'Copy Ramune' })).toBeDisabled();
    await expect(skins.getByRole('alert')).toContainText('You’ve reached the limit of 50 custom skins.');
  });

  test('the popup shows the active skin’s banner at its position', async ({ skins, popup }) => {
    await skins.getByRole('button', { name: 'New skin' }).click();
    await skins.getByRole('tab', { name: 'Images' }).click();
    const bannerField = skins.getByRole('group', { name: 'Banner' });
    const chooser = skins.waitForEvent('filechooser');
    await bannerField.getByRole('button', { name: 'Choose image…' }).click();
    await (await chooser).setFiles({ name: 'banner.png', mimeType: 'image/png', buffer: pixelPng });
    await bannerField.getByRole('slider', { name: 'Position' }).fill('20');
    await skins.getByRole('button', { name: 'Save', exact: true }).click();
    await skins.getByRole('button', { name: '← Skins' }).click();
    await card(skins, 'Cassette 2').click();

    await expect(popup.locator('#controls img')).toHaveAttribute('src', /^blob:/);
    await expect(popup.locator('#controls img')).toHaveCSS('object-position', '20% 20%');
    await expect(popup.getByRole('button', { name: 'Menu' })).toBeEnabled();
    await popup.getByRole('button', { name: 'Menu' }).click();
    await expect(popup.locator('#skins [aria-pressed="true"]')).toHaveCount(0);
  });
});
