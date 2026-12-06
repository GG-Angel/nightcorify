import { beforeEach, expect, it, vi } from 'vitest';
import { initEq } from '@/domain/eq-settings';
import { initSettings, type Settings } from '@/domain/settings';
import { fullPresetConfig } from '@/features/presets/config';
import { PresetLibrary } from '@/features/presets/library';
import type { SavedPreset } from '@/features/presets/types';

const { get, set } = vi.hoisted(() => ({
  get: vi.fn<() => Promise<{ userPresetsFull?: { order: string[]; entries: Record<string, unknown> } }>>(),
  set: vi.fn<
    (items: { userPresetsFull: { order: string[]; entries: Record<string, SavedPreset<Settings>> } }) => Promise<void>
  >(),
}));

vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get, set } } },
}));

const original = { ...initSettings, speed: 1.1 };
const edited = { ...original, speed: 1.2 };
const id = 'fb03a75c-349c-4b09-9b11-75504c3bea05';
const name = 'Late night';
const value = `m:${id}`;
const stored = (settings: unknown) => ({
  userPresetsFull: { order: [id], entries: { [id]: { name, settings } } },
});

beforeEach(() => {
  set.mockReset().mockResolvedValue(undefined);
  get.mockResolvedValue(stored(original));
});

it('loads a saved Distortion preset without a Preamp setting at unity gain', async () => {
  const legacy: Partial<Settings> = { ...original, distortionMix: 35 };
  delete legacy.distortionPreamp;
  get.mockResolvedValueOnce(stored(legacy));
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();

  expect(library.pick(value)?.settings).toEqual({ ...legacy, distortionPreamp: 0 });
});

it('inserts a bypassed EQ before Reverb in old presets and keeps saved EQ values while off', async () => {
  const legacy: Partial<Settings> = { ...original };
  delete legacy.eq;
  get.mockResolvedValueOnce(stored({ ...legacy, chain: ['tape', 'reverb', 'distortion', 'pitch'] }));
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const migrated = library.pick(value)!.settings;
  expect(migrated.chain).toEqual(['tape', 'eq', 'reverb', 'distortion', 'pitch', 'clipper']);
  expect(migrated.eq).toEqual(initEq);

  const edited = { ...migrated, eq: { ...initEq, low: { ...initEq.low, gain: 4, slope: 0.6 } } };
  expect(library.view(edited, id).unsavedValue).toBe(value);
  await library.save(id, edited);
  get.mockResolvedValueOnce(stored(edited));
  await library.load();
  expect(library.pick(value)?.settings).toEqual(edited);
});

it('adds an off clipper to old presets and treats enabling it as a preset edit', async () => {
  const { clipperEnabled, clipperDrive, clipperCeiling, ...legacy } = original;
  get.mockResolvedValueOnce(stored({ ...legacy, chain: ['pitch', 'tape', 'distortion', 'reverb', 'eq'] }));
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const migrated = library.pick(value)!.settings;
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

it('serializes same-name saves and updates or deletes only the requested ID', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const pendingWrite = Promise.withResolvers<void>();
  set.mockReturnValueOnce(pendingWrite.promise);

  const firstSave = library.saveAs(original, name);
  const secondSave = library.saveAs(original, name);
  await Promise.resolve();
  expect(set).toHaveBeenCalledTimes(1);
  pendingWrite.resolve();
  const [first, second] = await Promise.all([firstSave, secondSave]);
  expect(new Set([id, first, second]).size).toBe(3);
  expect(library.userOptions().map(({ duplicateNumber }) => duplicateNumber)).toEqual([1, 2, 3]);
  expect(library.view(original, second).selectedValue).toBe(`m:${second}`);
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
    userPresetsFull: {
      order: [id, second],
      entries: { [second]: { name, settings: edited }, [id]: { name, settings: original } },
    },
  });
  await expect(library.load()).resolves.toBe(true);
  expect(library.userOptions().map(({ id }) => id)).toEqual([id, second]);
  expect(library.find(second)?.settings).toEqual(edited);
  expect(library.find(first)).toBeUndefined();
});
