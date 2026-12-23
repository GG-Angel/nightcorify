import { readFile } from 'node:fs/promises';
import { initSettings, type LimitedSettings, type Settings } from '@nightcorify/formats/domain/mix-settings';
import { builtInSkins, cassetteSkin } from '@nightcorify/formats/skins/built-in-skins';
import { expect, type Page } from '@playwright/test';
import { test as extensionTest } from './fixtures/extension';
import { presetPicker, saveAsPreset, selectedPreset } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

const full = { ...initSettings, speed: 1.26 };
const limited = { speed: 0.9, preservePitch: true };

const test = extensionTest.extend<{ manager: Page }>({
  manager: async ({ mediaTab }, use) => {
    const page = await mediaTab.page.context().newPage();
    await page.goto(mediaTab.popupUrl.replace(/popup\.html$/, 'options.html'));
    await expect(page.getByRole('button', { name: 'Import…' })).toBeEnabled();
    await use(page);
  },
});

interface Seed {
  full?: Array<[string, Settings]>;
  limited?: Array<[string, LimitedSettings]>;
}

function seed(page: Page, presets: Seed) {
  return page.evaluate((seeded) => {
    const library = (rows: Array<[string, unknown]> = []) => {
      const entries = Object.fromEntries(rows.map(([name, settings]) => [crypto.randomUUID(), { name, settings }]));
      return { order: Object.keys(entries), entries };
    };
    return chrome.storage.local.set({
      userPresetsFull: library(seeded.full),
      userPresetsLimited: library(seeded.limited),
    });
  }, presets);
}

const storedNames = (page: Page) =>
  page.evaluate(async () => {
    interface Library {
      order: string[];
      entries: Record<string, { name: string }>;
    }
    const stored = await chrome.storage.local.get<{ userPresetsFull?: Library; userPresetsLimited?: Library }>([
      'userPresetsFull',
      'userPresetsLimited',
    ]);
    const names = (library?: Library) => library?.order.map((id) => library.entries[id]?.name) ?? [];
    return { full: names(stored.userPresetsFull), limited: names(stored.userPresetsLimited) };
  });

async function chooseFile(page: Page, name: string, contents: unknown) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^(Choose|Change) file…$/ }).click();
  const buffer = Buffer.isBuffer(contents) ? contents : Buffer.from(JSON.stringify(contents));
  await (await chooser).setFiles({ name, mimeType: 'application/json', buffer });
}

test.describe('preset manager', () => {
  test('closes only the Settings tab from its title bar', async ({ manager, mediaTab }) => {
    await manager.getByRole('link', { name: 'Presets', exact: true }).click();
    await expect(manager).toHaveURL(/#\/preset-manager$/);
    await Promise.all([
      manager.waitForEvent('close'),
      manager.getByRole('button', { name: 'Close settings', exact: true }).click(),
    ]);
    expect(mediaTab.page.isClosed()).toBe(false);
  });

  test('uses the stored skin', async ({ manager }) => {
    const desk = () => manager.evaluate(() => document.documentElement.style.getPropertyValue('--color-desk'));
    const ramune = builtInSkins.find(({ id }) => id === 'ramune');
    await manager.evaluate((id) => chrome.storage.local.set({ scheme: id }), ramune?.id);
    await expect.poll(desk).toBe(ramune?.colors.desk);
    await manager.evaluate(() => chrome.storage.local.remove('scheme'));
    await expect.poll(desk).toBe(cassetteSkin.colors.desk);
  });

  test('distinguishes an unavailable library from an empty library', async ({ manager }) => {
    const alert = manager.getByRole('alert');
    const importButton = manager.getByRole('button', { name: 'Import…' });
    await manager.evaluate(() => chrome.storage.local.set({ userPresetsFull: { invalid: true } }));
    await expect(alert).not.toBeEmpty();
    await expect(importButton).toBeDisabled();

    await manager.evaluate(() => chrome.storage.local.remove('userPresetsFull'));
    await expect(alert).toBeEmpty();
    await expect(importButton).toBeEnabled();
  });

  test('resets presets that could not be read after confirmation', async ({ manager }) => {
    const alert = manager.getByRole('alert');
    await manager.evaluate(() =>
      chrome.storage.local.set({ userPresetsFull: { invalid: true }, userPresetsLimited: { invalid: true } }),
    );
    await manager.getByRole('button', { name: 'Reset presets…', exact: true }).click();
    const dialog = manager.getByRole('alertdialog', { name: 'Reset presets' });
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(alert).not.toBeEmpty();

    await manager.getByRole('button', { name: 'Reset presets…', exact: true }).click();
    await dialog.getByRole('button', { name: 'Reset presets', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(alert).toBeEmpty();
    await expect(manager.getByRole('button', { name: 'Import…' })).toBeEnabled();
    expect(await storedNames(manager)).toEqual({ full: [], limited: [] });
  });

  test('keeps all preset columns usable in a narrow viewport', async ({ manager }) => {
    await manager.setViewportSize({ width: 320, height: 720 });
    const name = 'W'.repeat(24);
    await seed(manager, { full: [[name, full]] });
    const table = manager.getByRole('table', { name: 'Saved presets' });
    const frame = table.locator('xpath=..');
    const row = table.getByRole('row').last();
    const rename = row.getByRole('button', { name: `Rename ${name}, Full` });
    await expect(rename).toBeVisible();
    expect(await frame.evaluate((element) => element.scrollWidth)).toBe(
      await frame.evaluate((element) => element.clientWidth),
    );
    const height = (await row.boundingBox())?.height;
    await rename.click();
    await expect(row.getByRole('textbox', { name: 'Preset name' })).toBeFocused();
    expect((await row.boundingBox())?.height).toBe(height);
  });

  test('keeps the popup selection in sync with manager edits', async ({ manager, popup }) => {
    await saveAsPreset(popup, 'Chill');
    const speed = popup.getByRole('slider', { name: 'Speed' });
    await speed.press('ArrowRight');
    const editedSpeed = await speed.inputValue();
    await manager.getByRole('button', { name: 'Rename Chill, Full' }).click();
    const input = manager.getByRole('textbox', { name: 'Preset name' });
    await input.fill('Calm');
    await input.press('Enter');
    await expect(selectedPreset(popup)).toContainText('Calm');

    await manager.getByRole('checkbox', { name: 'Calm', exact: true }).check();
    await manager.getByRole('button', { name: 'Delete', exact: true }).click();
    await manager.getByRole('button', { name: 'Delete 1 preset', exact: true }).click();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
    await expect(speed).toHaveValue(editedSpeed);
  });

  test('sorts, selects, and exports saved presets across modes', async ({ manager }) => {
    await seed(manager, {
      full: [
        ['Late Night', full],
        ['Late Night', { ...full, speed: 1.5 }],
        ...Array.from({ length: 20 }, (_, index): [string, Settings] => [`Tape ${index + 1}`, full]),
      ],
      limited: [['Late Night', limited]],
    });
    const table = manager.getByRole('table', { name: 'Saved presets' });
    const exportButton = manager.getByRole('button', { name: 'Export', exact: true });
    await expect(exportButton).toBeDisabled();

    const all = table.getByRole('columnheader', { name: 'Selection' }).getByRole('checkbox');
    await all.check();
    await expect(table.locator('tbody input:checked')).toHaveCount(23);
    await all.uncheck();
    await expect(exportButton).toBeDisabled();
    await table.getByRole('checkbox', { name: 'Late Night 1', exact: true }).check();
    await table.getByRole('checkbox', { name: 'Late Night 2', exact: true }).check();
    await table.getByRole('checkbox', { name: 'Late Night', exact: true }).check();
    await expect(all).toHaveJSProperty('indeterminate', true);

    const controls = table.getByRole('button', { name: 'Controls', exact: true });
    await controls.click();
    await controls.click();
    await expect(table.getByRole('columnheader', { name: 'Controls' })).toHaveAttribute('aria-sort', 'descending');
    await expect(
      table.getByRole('row').nth(1).getByRole('checkbox', { name: 'Late Night', exact: true }),
    ).toBeVisible();

    const downloadReady = manager.waitForEvent('download');
    await exportButton.click();
    const download = await downloadReady;
    expect(download.suggestedFilename()).toBe('nightcorify-presets.json');
    expect(JSON.parse(await readFile(await download.path(), 'utf8'))).toEqual({
      version: 1,
      presets: [
        { mode: 'full', name: 'Late Night', settings: full },
        { mode: 'full', name: 'Late Night', settings: { ...full, speed: 1.5 } },
        { mode: 'limited', name: 'Late Night', settings: limited },
      ],
    });
  });

  test('renames presets in place', async ({ manager }) => {
    await seed(manager, {
      full: [
        ['Chill', full],
        ['Tape', full],
      ],
    });
    const input = manager.getByRole('textbox', { name: 'Preset name' });
    await manager.getByRole('button', { name: 'Rename Chill, Full' }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveJSProperty('selectionEnd', 'Chill'.length);
    await input.fill('Calm');
    await input.press('Enter');
    const calm = manager.getByRole('button', { name: 'Rename Calm, Full' });
    await expect(calm).toBeFocused();
    expect(await storedNames(manager)).toEqual({ full: ['Calm', 'Tape'], limited: [] });

    await calm.click();
    await input.fill('Ignored');
    await input.press('Escape');
    await expect(calm).toBeFocused();

    await calm.click();
    await input.fill('  ');
    await input.press('Enter');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await manager.getByRole('heading', { name: 'Your Presets', exact: true }).click();
    await expect(input).toBeHidden();

    await manager.getByRole('button', { name: 'Rename Tape, Full' }).click();
    await input.fill('Tape deck');
    await calm.click();
    await expect(input).toHaveValue('Calm');
    await expect.poll(() => storedNames(manager)).toEqual({ full: ['Calm', 'Tape deck'], limited: [] });

    await manager.evaluate(() => {
      let fail = true;
      chrome.storage.local.set = new Proxy(chrome.storage.local.set, {
        apply(target, receiver, args) {
          if (fail && args[0]?.userPresetsFull) {
            fail = false;
            return Promise.reject(new Error('Test rename failure'));
          }
          return Reflect.apply(target, receiver, args);
        },
      });
    });
    await input.fill('Unsaved');
    await manager.getByRole('button', { name: 'Rename Tape deck, Full' }).click();
    await expect(input).toHaveValue('Tape deck');
    await expect(manager.getByRole('alert').filter({ hasText: 'Calm' })).toBeVisible();
    expect(await storedNames(manager)).toEqual({ full: ['Calm', 'Tape deck'], limited: [] });
  });

  test('leaving an untouched name field keeps a rename made in another tab', async ({ manager }) => {
    await seed(manager, { full: [['Chill', full]] });
    const other = await manager.context().newPage();
    await other.goto(manager.url());
    await manager.getByRole('button', { name: 'Rename Chill, Full' }).click();
    const draft = manager.getByRole('textbox', { name: 'Preset name' });
    await expect(draft).toHaveValue('Chill');

    await other.getByRole('button', { name: 'Rename Chill, Full' }).click();
    const input = other.getByRole('textbox', { name: 'Preset name' });
    await input.fill('Calm');
    await input.press('Enter');
    await expect(manager.getByRole('checkbox', { name: 'Calm', exact: true })).toBeVisible();
    await expect(draft).toHaveValue('Chill');

    await draft.press('Tab');
    await expect(draft).toBeHidden();
    await expect(manager.getByRole('button', { name: 'Rename Calm, Full' })).toBeVisible();
    expect(await storedNames(manager)).toEqual({ full: ['Calm'], limited: [] });
  });

  test('deletes selected presets after confirmation', async ({ manager }) => {
    await seed(manager, {
      full: [
        ['Chill', full],
        ['Tape', full],
      ],
      limited: [['Slow', limited]],
    });
    const remove = manager.getByRole('button', { name: 'Delete', exact: true });
    const dialog = manager.getByRole('alertdialog', { name: 'Delete presets' });
    await manager.getByRole('checkbox', { name: 'Chill', exact: true }).check();
    await manager.getByRole('checkbox', { name: 'Slow', exact: true }).check();
    await remove.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(remove).toBeFocused();

    await remove.click();
    await dialog.getByRole('heading', { name: 'Delete presets' }).click();
    await expect(dialog).toBeVisible();
    await manager.mouse.click(1, 1);
    await expect(dialog).toBeHidden();
    await expect(remove).toBeFocused();

    await remove.click();
    await dialog.getByRole('button', { name: 'Delete 2 presets' }).click();
    await expect(dialog).toBeHidden();
    await expect(remove).toBeDisabled();
    await expect(manager.locator('tbody input:checked')).toHaveCount(0);
    expect(await storedNames(manager)).toEqual({ full: ['Tape'], limited: [] });
  });

  test('dismisses the import dialog with a backdrop click or Escape, but not a drag from inside', async ({
    manager,
  }) => {
    const open = manager.getByRole('button', { name: 'Import…' });
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    await open.click();
    const title = dialog.getByRole('heading', { name: 'Import presets' });
    await title.hover();
    await manager.mouse.down();
    await manager.mouse.move(1, 1);
    await manager.mouse.up();
    await expect(dialog).toBeVisible();
    await manager.mouse.click(1, 1);
    await expect(dialog).toBeHidden();

    await open.click();
    await manager.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('imports the chosen presets from a file', async ({ manager }) => {
    await seed(manager, { full: [['Chill', full]] });
    await manager.getByRole('button', { name: 'Import…' }).click();
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    await chooseFile(manager, 'my-presets.json', {
      version: 1,
      presets: [
        { mode: 'full', name: 'Chill', settings: { ...full, speed: 1.1 } },
        { mode: 'full', name: 'Daycore', settings: { ...full, speed: 0.8 } },
        { mode: 'limited', name: 'Slow', settings: limited },
      ],
    });
    const table = dialog.getByRole('table', { name: 'Presets in file' });
    await table.getByRole('checkbox', { name: 'Slow', exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Import 2 presets' }).click();

    await expect.poll(() => storedNames(manager)).toEqual({ full: ['Chill', 'Chill', 'Daycore'], limited: [] });
  });

  test('keeps the import dialog height stable while the preview scrolls', async ({ manager }) => {
    const viewport = { width: 480, height: 320 };
    await manager.setViewportSize(viewport);
    await manager.getByRole('button', { name: 'Import…' }).click();
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    const dialogHeight = () => dialog.evaluate((element) => element.getBoundingClientRect().height);
    const initialHeight = await dialogHeight();
    expect(initialHeight).toBeLessThan(viewport.height);

    const entry = { mode: 'limited', name: 'Chill', settings: limited };
    await chooseFile(manager, 'one.json', { version: 1, presets: [entry] });
    await expect(dialog.getByRole('checkbox', { name: 'Chill', exact: true })).toBeChecked();
    expect(await dialogHeight()).toBe(initialHeight);

    const presets = Array.from({ length: 24 }, (_, index) => ({ ...entry, name: `Preset ${index + 1}` }));
    await chooseFile(manager, 'many.json', { version: 1, presets });
    const preview = dialog.getByRole('table', { name: 'Presets in file' });
    await expect(preview.getByRole('checkbox', { name: 'Preset 24', exact: true })).toBeChecked();
    expect(await dialogHeight()).toBe(initialHeight);
    await expect(dialog.getByRole('button', { name: /^Import\b/ })).toBeInViewport({ ratio: 1 });

    const frame = preview.locator('..');
    expect(await frame.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  });

  test('shows the latest preset action status below the saved presets and then clears it', async ({ manager }) => {
    await manager.clock.install();
    await manager.getByRole('button', { name: 'Import…' }).click();
    await chooseFile(manager, 'my-presets.json', {
      version: 1,
      presets: [{ mode: 'full', name: 'Chill', settings: full }],
    });
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    await dialog.getByRole('button', { name: 'Import 1 preset' }).click();

    const status = manager.getByRole('status');
    await expect(status).toHaveText('Imported 1 preset.');
    const savedPresets = manager.getByRole('table', { name: 'Saved presets' });
    const gridBottom = await savedPresets.evaluate((element) => element.getBoundingClientRect().bottom);
    const statusTop = await status.evaluate((element) => element.getBoundingClientRect().top);
    expect(statusTop).toBeGreaterThanOrEqual(gridBottom);

    await savedPresets.getByRole('checkbox', { name: 'Chill' }).check();
    const download = manager.waitForEvent('download');
    await manager.getByRole('button', { name: 'Export', exact: true }).click();
    await download;
    await expect(status).toHaveText('Exported 1 preset.');

    await manager.getByRole('button', { name: 'Delete', exact: true }).click();
    await manager.getByRole('alertdialog').getByRole('button', { name: 'Delete 1 preset' }).click();
    await expect(status).toHaveText('Deleted 1 preset.');
    await manager.clock.fastForward(5000);
    await expect(status).toBeEmpty();
  });

  test('can select one of two same-name presets from a file', async ({ manager }) => {
    await manager.getByRole('button', { name: 'Import…' }).click();
    await chooseFile(manager, 'copies.json', {
      version: 1,
      presets: [
        { mode: 'full', name: 'Chill', settings: full },
        { mode: 'limited', name: 'Chill', settings: limited },
        { mode: 'full', name: 'Chill', settings: { ...full, speed: 1.4 } },
      ],
    });
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    await dialog.getByRole('checkbox', { name: 'Chill 1', exact: true }).uncheck();
    await dialog.getByRole('checkbox', { name: 'Chill', exact: true }).uncheck();
    await expect(dialog.getByRole('checkbox', { name: 'Chill 2', exact: true })).toBeChecked();
    await dialog.getByRole('button', { name: 'Import 1 preset' }).click();
    await expect(dialog).toBeHidden();

    expect(await storedNames(manager)).toEqual({ full: ['Chill'], limited: [] });
    const speeds = await manager.evaluate(async () => {
      const { userPresetsFull } = await chrome.storage.local.get<{
        userPresetsFull: { entries: Record<string, { settings: Settings }> };
      }>('userPresetsFull');
      return Object.values(userPresetsFull.entries).map(({ settings }) => settings.speed);
    });
    expect(speeds).toEqual([1.4]);
  });

  test('a failed mixed-mode import leaves both libraries unchanged and can be retried', async ({ manager }) => {
    await seed(manager, { full: [['Chill', full]] });
    await manager.evaluate(() => {
      let fail = true;
      chrome.storage.local.set = new Proxy(chrome.storage.local.set, {
        apply(target, receiver, args) {
          if (fail && args[0]?.userPresetsLimited) {
            fail = false;
            return Promise.reject(new Error('Test import failure'));
          }
          return Reflect.apply(target, receiver, args);
        },
      });
    });
    await manager.getByRole('button', { name: 'Import…' }).click();
    await chooseFile(manager, 'mixed.json', {
      version: 1,
      presets: [
        { mode: 'full', name: 'Daycore', settings: full },
        { mode: 'limited', name: 'Slow', settings: limited },
      ],
    });
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    const submit = dialog.getByRole('button', { name: 'Import 2 presets' });
    await submit.click();
    await expect(dialog.getByRole('alert')).not.toBeEmpty();
    expect(await storedNames(manager)).toEqual({ full: ['Chill'], limited: [] });

    await submit.click();
    await expect(dialog).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: ['Chill', 'Daycore'], limited: ['Slow'] });
  });

  test('cannot import the old selection while a dropped replacement file is loading', async ({ manager }) => {
    await manager.evaluate(() => {
      const text = Blob.prototype.text;
      File.prototype.text = function (this: File) {
        if (this.name !== 'replacement.json') {
          return text.call(this);
        }

        const read = Promise.withResolvers<string>();
        document.addEventListener('complete-test-read', () => void text.call(this).then(read.resolve, read.reject), {
          once: true,
        });
        return read.promise;
      };
    });
    const contents = (name: string) => ({ version: 1, presets: [{ mode: 'limited', name, settings: limited }] });
    await manager.getByRole('button', { name: 'Import…' }).click();
    await chooseFile(manager, 'original.json', contents('Original'));
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    const submit = dialog.getByRole('button').last();
    await expect(submit).toBeEnabled();
    await dialog.getByText('original.json').evaluate((target, content) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([JSON.stringify(content)], 'replacement.json'));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
    }, contents('Replacement'));
    await expect(submit).toBeDisabled();
    await manager.evaluate(() => document.dispatchEvent(new Event('complete-test-read')));
    await expect(dialog.getByRole('checkbox', { name: 'Replacement', exact: true })).toBeChecked();
    await submit.click();
    await expect(dialog).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: [], limited: ['Replacement'] });
  });

  test('rejects files that are not valid preset files', async ({ manager }) => {
    const valid = { mode: 'limited', name: 'Slow', settings: limited };
    await manager.getByRole('button', { name: 'Import…' }).click();
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    const submit = dialog.getByRole('button', { name: /^Import\b/ });
    for (const [name, contents] of [
      ['notes.json', Buffer.from('not json')],
      ['old.json', { version: 2, presets: [valid] }],
      ['empty.json', { version: 1, presets: [] }],
      ['partial.json', { version: 1, presets: [valid, { ...valid, mode: 'turbo' }] }],
      ['large.json', Buffer.alloc(1024 * 1024 + 1, ' ')],
    ] as const) {
      await chooseFile(manager, name, contents);
      await expect(dialog.getByRole('alert')).toContainText(name);
      await expect(dialog.getByRole('button', { name: 'Choose file…' })).toBeFocused();
      await expect(submit).toBeDisabled();
    }

    await chooseFile(manager, 'good.json', { version: 1, presets: [valid] });
    await expect(dialog.getByRole('alert')).toBeEmpty();
    await expect(submit).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: [], limited: [] });
  });
});
