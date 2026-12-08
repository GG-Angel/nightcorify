import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { initSettings, type LimitedSettings, type Settings } from '../../src/domain/mix-settings';
import { test as extensionTest } from './fixtures/extension';
import { presetPicker, saveAsPreset, selectedPreset } from './fixtures/popup';

declare const chrome: typeof import('wxt/browser').browser;

const full = { ...initSettings, speed: 1.26 };
const limited = { speed: 0.9, preservePitch: true };

const test = extensionTest.extend<{ manager: Page }>({
  manager: async ({ mediaTab }, use) => {
    const page = await mediaTab.page.context().newPage();
    await page.goto(mediaTab.popupUrl.replace(/popup\.html$/, 'options.html'));
    await expect(page.getByRole('table', { name: 'Saved presets' })).toContainText('No saved presets.');
    await use(page);
  },
});

type Seed = { full?: Array<[string, Settings]>; limited?: Array<[string, LimitedSettings]> };

function seed(page: Page, presets: Seed) {
  return page.evaluate(({ full = [], limited = [] }) => {
    const library = (presets: Array<[string, unknown]>) => {
      const entries = Object.fromEntries(presets.map(([name, settings]) => [crypto.randomUUID(), { name, settings }]));
      return { order: Object.keys(entries), entries };
    };
    return chrome.storage.local.set({ userPresetsFull: library(full), userPresetsLimited: library(limited) });
  }, presets);
}

const storedNames = (page: Page) =>
  page.evaluate(async () => {
    type Stored = { order: string[]; entries: Record<string, { name: string }> } | undefined;
    const stored = await chrome.storage.local.get(['userPresetsFull', 'userPresetsLimited']);
    const names = (library: Stored) => library?.order.map((id) => library.entries[id]?.name) ?? [];
    return { full: names(stored.userPresetsFull as Stored), limited: names(stored.userPresetsLimited as Stored) };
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
    await expect(manager).toHaveURL(/#preset-manager$/);
    await Promise.all([
      manager.waitForEvent('close'),
      manager.getByRole('button', { name: 'Close settings', exact: true }).click(),
    ]);
    expect(mediaTab.page.isClosed()).toBe(false);
  });

  test('uses the stored skin', async ({ manager }) => {
    await manager.evaluate(() => chrome.storage.local.set({ scheme: 'ramune' }));
    await expect(manager.locator('html')).toHaveAttribute('data-scheme', 'ramune');
    await manager.evaluate(() => chrome.storage.local.remove('scheme'));
    await expect(manager.locator('[data-scheme]')).toHaveCount(0);
  });

  test('distinguishes an unavailable library from an empty library', async ({ manager }) => {
    await manager.evaluate(() => chrome.storage.local.set({ userPresetsFull: { invalid: true } }));
    await expect(manager.getByRole('alert')).toHaveText('Could not load presets.');
    const table = manager.getByRole('table', { name: 'Saved presets' });
    await expect(table).toContainText('Saved presets are unavailable.');
    await expect(table).not.toContainText('No saved presets.');
    await expect(manager.getByRole('button', { name: 'Import…' })).toBeDisabled();

    await manager.evaluate(() => chrome.storage.local.remove('userPresetsFull'));
    await expect(table).toContainText('No saved presets.');
    await expect(manager.getByRole('button', { name: 'Import…' })).toBeEnabled();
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
    const editedSpeed = await speed.getAttribute('aria-valuetext');
    expect(editedSpeed).not.toBeNull();
    await manager.getByRole('button', { name: 'Rename Chill, Full' }).click();
    const input = manager.getByRole('textbox', { name: 'Preset name' });
    await input.fill('Calm');
    await input.press('Enter');
    await expect(selectedPreset(popup)).toContainText('Calm');

    await manager.getByRole('checkbox', { name: 'Calm', exact: true }).check();
    await manager.getByRole('button', { name: 'Delete', exact: true }).click();
    await manager.getByRole('button', { name: 'Delete 1 preset', exact: true }).click();
    await expect(presetPicker(popup)).toHaveAttribute('data-value', '');
    await expect(speed).toHaveAttribute('aria-valuetext', editedSpeed!);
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
    const frame = table.locator('xpath=..');
    await expect(table.getByRole('row')).toHaveCount(24);
    const exportButton = manager.getByRole('button', { name: 'Export', exact: true });
    await expect(exportButton).toBeDisabled();

    const header = table.getByRole('columnheader', { name: 'Name', exact: true });
    const headerY = (await header.boundingBox())?.y;
    expect(await frame.evaluate((element) => (element.scrollTop = element.scrollHeight))).toBeGreaterThan(0);
    expect((await header.boundingBox())?.y).toBe(headerY);
    const tableRight = await table.evaluate((element) => element.getBoundingClientRect().right);
    const frameRight = await frame.evaluate((element) => element.getBoundingClientRect().right - element.clientLeft);
    expect.soft(tableRight).toBeCloseTo(frameRight);

    const all = table.getByRole('columnheader', { name: 'Selection' }).getByRole('checkbox');
    await expect.soft(all).toHaveCSS('cursor', 'pointer');
    await all.check();
    await expect(manager.getByText('23 selected')).toBeVisible();
    await expect.soft(all).toHaveCSS('border-top-width', '0px');
    expect(await all.evaluate((checkbox) => getComputedStyle(checkbox, '::after').borderTopColor)).toBe(
      'rgb(255, 255, 255)',
    );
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
    await expect(table.getByRole('row').nth(1)).toContainText('Limited');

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
    await expect(manager.getByText('Enter a name.')).toBeVisible();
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
    await expect(manager.getByRole('alert').filter({ hasText: 'Could not rename “Calm”.' })).toBeVisible();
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
    await expect(dialog).toContainText('Delete 2 presets? You cannot undo this.');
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
    await expect(manager.getByText('selected', { exact: false })).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: ['Tape'], limited: [] });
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
    await expect(table.getByRole('checkbox', { name: 'Chill', exact: true })).toBeChecked();
    await expect(table.getByText('Exists', { exact: true })).toHaveCount(1);
    await table.getByRole('checkbox', { name: 'Slow', exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Import 2 presets' }).click();

    await expect(dialog).toBeHidden();
    await expect(manager.getByRole('status')).toHaveText('Imported 2 presets.');
    await expect(manager.getByRole('button', { name: 'Import…' })).toBeFocused();
    await expect(manager.getByRole('button', { name: 'Rename Chill 2, Full' })).toBeVisible();
    expect(await storedNames(manager)).toEqual({ full: ['Chill', 'Chill', 'Daycore'], limited: [] });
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
      const { userPresetsFull } = await chrome.storage.local.get('userPresetsFull');
      const library = userPresetsFull as { entries: Record<string, { settings: Settings }> };
      return Object.values(library.entries).map(({ settings }) => settings.speed);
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
    await expect(dialog.getByRole('alert')).toHaveText('Could not import presets. Try again.');
    expect(await storedNames(manager)).toEqual({ full: ['Chill'], limited: [] });

    await submit.click();
    await expect(dialog).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: ['Chill', 'Daycore'], limited: ['Slow'] });
  });

  test('cannot import the old selection while a dropped replacement file is loading', async ({ manager }) => {
    await manager.evaluate(() => {
      const text = Blob.prototype.text;
      File.prototype.text = function (this: File) {
        if (this.name !== 'replacement.json') return text.call(this);
        return new Promise((resolve, reject) => {
          document.addEventListener('complete-test-read', () => void text.call(this).then(resolve, reject), {
            once: true,
          });
        });
      };
    });
    const contents = (name: string) => ({ version: 1, presets: [{ mode: 'limited', name, settings: limited }] });
    await manager.getByRole('button', { name: 'Import…' }).click();
    await chooseFile(manager, 'original.json', contents('Original'));
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    const submit = dialog.getByRole('button', { name: 'Import 1 preset' });
    await expect(submit).toBeEnabled();
    await dialog.getByText('original.json').evaluate((target, content) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([JSON.stringify(content)], 'replacement.json'));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
    }, contents('Replacement'));
    await expect(dialog.getByRole('button', { name: 'Reading file…' })).toBeDisabled();
    await expect(submit).toBeHidden();
    await manager.evaluate(() => document.dispatchEvent(new Event('complete-test-read')));
    await submit.click();
    await expect(dialog).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: [], limited: ['Replacement'] });
  });

  test('rejects files that are not valid preset files', async ({ manager }) => {
    const valid = { mode: 'limited', name: 'Slow', settings: limited };
    await manager.getByRole('button', { name: 'Import…' }).click();
    const dialog = manager.getByRole('dialog', { name: 'Import presets' });
    const submit = dialog.getByRole('button', { name: 'Import', exact: true });
    for (const [name, contents, message] of [
      ['notes.json', Buffer.from('not json'), '“notes.json” is not a Nightcorify preset file.'],
      ['old.json', { version: 2, presets: [valid] }, '“old.json” is not a Nightcorify preset file.'],
      ['empty.json', { version: 1, presets: [] }, '“empty.json” has no presets.'],
      [
        'partial.json',
        { version: 1, presets: [valid, { ...valid, mode: 'turbo' }] },
        '“partial.json” has a preset that is not valid.',
      ],
      ['large.json', Buffer.alloc(1024 * 1024 + 1, ' '), '“large.json” is too large.'],
    ] as const) {
      await chooseFile(manager, name, contents);
      await expect(dialog.getByRole('alert')).toHaveText(message);
      await expect(dialog.getByRole('button', { name: 'Choose file…' })).toBeFocused();
      await expect(submit).toBeDisabled();
    }

    await chooseFile(manager, 'good.json', { version: 1, presets: [valid] });
    await expect(dialog.getByRole('alert')).toBeEmpty();
    await expect(dialog.getByRole('button', { name: 'Import 1 preset' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    expect(await storedNames(manager)).toEqual({ full: [], limited: [] });
  });
});
