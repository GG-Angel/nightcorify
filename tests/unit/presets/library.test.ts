import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest';
import { initEq } from '@/domain/equalizer-settings';
import { initSettings, type Settings } from '@/domain/mix-settings';
import { fullPresetConfig } from '@/features/presets/preset-library-config';
import { PresetLibrary } from '@/features/presets/preset-library';
import { commitPresetChanges } from '@/features/presets/preset-storage';
import type { SavedPreset } from '@/features/presets/preset-types';

const { get, set } = vi.hoisted(() => ({
  get: vi.fn<(key: string) => Promise<unknown>>(),
  set: vi.fn<
    (items: { userPresetsFull: { order: string[]; entries: Record<string, SavedPreset<Settings>> } }) => Promise<void>
  >(),
}));

vi.mock('@/extension/browser-local-storage', () => ({ readStorage: get, writeStorage: set }));

const original = { ...initSettings, speed: 1.1 };
const edited = { ...original, speed: 1.2 };
const id = 'fb03a75c-349c-4b09-9b11-75504c3bea05';
const name = 'Late night';
const value = `m:${id}`;
const stored = (settings: unknown) => ({
  userPresetsFull: { order: [id], entries: { [id]: { name, settings } } },
});
let data: { userPresetsFull?: { order: string[]; entries: Record<string, unknown> } };
const persist = (items: Parameters<typeof set>[0]) => {
  data = items;
  return Promise.resolve();
};

beforeEach(() => {
  let queue = Promise.resolve();
  vi.stubGlobal('navigator', {
    locks: {
      request<T>(_name: string, _options: LockOptions, task: () => Promise<T>) {
        const result = queue.then(task);
        queue = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    },
  });
  data = stored(original);
  set.mockReset().mockImplementation(persist);
  get.mockReset().mockImplementation(async (key) => (key === 'userPresetsFull' ? data.userPresetsFull : undefined));
});

afterEach(() => vi.unstubAllGlobals());

it('loads a saved Distortion preset without a Preamp setting at unity gain', async () => {
  const legacy: Partial<Settings> = { ...original, distortionMix: 35 };
  delete legacy.distortionPreamp;
  get.mockResolvedValueOnce(stored(legacy).userPresetsFull);
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();

  expect(library.pick(value)?.settings).toEqual({ ...legacy, distortionPreamp: 0 });
});

it('inserts a bypassed EQ before Reverb in old presets and keeps saved EQ values while off', async () => {
  const legacy: Partial<Settings> = { ...original };
  delete legacy.eq;
  get.mockResolvedValueOnce(stored({ ...legacy, chain: ['tape', 'reverb', 'distortion', 'pitch'] }).userPresetsFull);
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const migrated = library.pick(value)?.settings;
  assert.isDefined(migrated, 'Expected the saved preset.');
  expect(migrated.chain).toEqual(['tape', 'eq', 'reverb', 'distortion', 'pitch', 'clipper']);
  expect(migrated.eq).toEqual(initEq);

  const eqEdited = { ...migrated, eq: { ...initEq, low: { ...initEq.low, gain: 4, slope: 0.6 } } };
  expect(library.view(eqEdited, id).unsavedValue).toBe(value);
  await library.save(id, eqEdited);
  get.mockResolvedValueOnce(stored(eqEdited).userPresetsFull);
  await library.load();
  expect(library.pick(value)?.settings).toEqual(eqEdited);
});

it('adds an off clipper to old presets and treats enabling it as a preset edit', async () => {
  const { clipperEnabled, clipperDrive, clipperCeiling, ...legacy } = original;
  get.mockResolvedValueOnce(
    stored({ ...legacy, chain: ['pitch', 'tape', 'distortion', 'reverb', 'eq'] }).userPresetsFull,
  );
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const migrated = library.pick(value)?.settings;
  assert.isDefined(migrated, 'Expected the saved preset.');
  expect(migrated).toEqual({
    ...legacy,
    chain: ['pitch', 'tape', 'distortion', 'reverb', 'eq', 'clipper'],
    clipperEnabled,
    clipperDrive,
    clipperCeiling,
  });
  const enabled = { ...migrated, clipperEnabled: true };
  expect(library.view(enabled, id).unsavedValue).toBe(value);
  await library.save(id, enabled);
  expect(set).toHaveBeenLastCalledWith(stored(enabled));
});

it('treats a different effect order as an unsaved edit and matches again when restored', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const reordered = { ...original, chain: [...original.chain].reverse() };
  expect(library.view(reordered, id).unsavedValue).toBe(value);
  expect(library.view(original, id).unsavedValue).toBeUndefined();
});

it('keeps edits unsaved after a rejected write and allows retrying', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const options = library.userOptions();
  const error = new Error('Storage unavailable');
  set.mockRejectedValueOnce(error);

  await expect(library.save(id, edited)).rejects.toBe(error);
  expect(library.view(edited, id)).toMatchObject({ selectedValue: value, unsavedValue: value });
  expect(library.pick(value)?.settings).toEqual(original);
  expect(library.userOptions()).toBe(options);

  await library.save(id, edited);
  expect(library.view(edited, id).unsavedValue).toBeUndefined();
  expect(library.userOptions()[0]?.settings).toEqual(edited);
  expect(set).toHaveBeenLastCalledWith(stored(edited));
});

it('serializes same-name saves across library instances and updates or deletes only the requested ID', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  const otherLibrary = new PresetLibrary(fullPresetConfig);
  await Promise.all([library.load(), otherLibrary.load()]);
  const pendingWrite = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  set.mockImplementationOnce(async (items) => {
    started.resolve();
    await pendingWrite.promise;
    await persist(items);
  });

  const firstSave = library.saveAs(original, name);
  const secondSave = otherLibrary.saveAs(original, name);
  await started.promise;
  expect(set).toHaveBeenCalledTimes(1);
  pendingWrite.resolve();
  const [first, second] = await Promise.all([firstSave, secondSave]);
  expect(new Set([id, first, second]).size).toBe(3);
  expect(otherLibrary.userOptions().map(({ duplicateNumber }) => duplicateNumber)).toEqual([1, 2, 3]);
  expect(otherLibrary.view(original, second).selectedValue).toBe(`m:${second}`);
  expect(library.view(original).canDelete).toBe(false);

  await library.save(second, edited);
  await library.delete(first);
  expect(await library.save(first, edited)).toBe(false);
  expect(set).toHaveBeenLastCalledWith({
    userPresetsFull: {
      order: [id, second],
      entries: { [id]: { name, settings: original }, [second]: { name, settings: edited } },
    },
  });
  get.mockResolvedValueOnce({
    order: [id, second],
    entries: { [second]: { name, settings: edited }, [id]: { name, settings: original } },
  });
  await expect(library.load()).resolves.toBe(true);
  expect(library.userOptions().map((option) => option.id)).toEqual([id, second]);
  expect(library.find(second)?.settings).toEqual(edited);
  expect(library.find(first)).toBeUndefined();
});

it('adds, renames, and deletes several presets with one write each', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  await expect(commitPresetChanges(library.prepareAdd([]).change)).resolves.toBe(false);
  expect(set).not.toHaveBeenCalled();

  const batch = library.prepareAdd([
    { name, settings: edited },
    { name: 'Tape', settings: original },
  ]);
  await commitPresetChanges(batch.change);
  const [first, second] = batch.ids;
  assert.isDefined(first, 'Expected the first preset ID.');
  assert.isDefined(second, 'Expected the second preset ID.');
  expect(set).toHaveBeenCalledTimes(1);
  expect(library.userOptions().map((option) => [option.name, option.duplicateNumber])).toEqual([
    [name, 1],
    [name, 2],
    ['Tape', undefined],
  ]);

  await expect(library.rename(second, 'Tape deck')).resolves.toBe(true);
  expect(library.find(second)).toEqual({ name: 'Tape deck', settings: original });
  await expect(commitPresetChanges(library.prepareDelete([id, first]))).resolves.toBe(true);
  expect(library.userOptions().map((option) => option.id)).toEqual([second]);
  await expect(library.delete(id)).resolves.toBe(false);
  await expect(library.rename(id, 'Missing')).resolves.toBe(false);
  expect(set).toHaveBeenCalledTimes(3);
});

it('loads across instances only after pending writes finish', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  const otherLibrary = new PresetLibrary(fullPresetConfig);
  const pendingWrite = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  set.mockImplementationOnce(async (items) => {
    started.resolve();
    await pendingWrite.promise;
    await persist(items);
  });

  const renaming = library.rename(id, 'Calm');
  await started.promise;
  const loading = otherLibrary.load();
  pendingWrite.resolve();
  await Promise.all([renaming, loading]);
  expect(otherLibrary.find(id)?.name).toBe('Calm');
});
