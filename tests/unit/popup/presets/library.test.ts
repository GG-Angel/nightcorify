import { beforeEach, expect, it, vi } from 'vitest';
import { initEq } from '@/model/eq-settings';
import { initSettings, type Settings } from '@/model/settings';
import { fullPresetConfig } from '@/popup/presets/config';
import { PresetLibrary } from '@/popup/presets/library';

const { get, set } = vi.hoisted(() => ({
  get: vi.fn<() => Promise<{ presets: Record<string, unknown> }>>(),
  set: vi.fn<(items: { presets: Record<string, Settings> }) => Promise<void>>(),
}));

vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get, set } } },
}));

const original = { ...initSettings, speed: 1.1 };
const edited = { ...original, speed: 1.2 };

beforeEach(() => {
  set.mockReset().mockResolvedValue(undefined);
  get.mockResolvedValue({ presets: { 'Late night': original } });
});

it('loads a saved Distortion preset without a Preamp setting at unity gain', async () => {
  const { distortionPreamp: _preamp, ...legacy } = { ...original, distortionMix: 35 };
  get.mockResolvedValueOnce({ presets: { 'Late night': legacy } });
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();

  expect(library.pick('m:Late night')).toEqual({ ...legacy, distortionPreamp: 0 });
});

it('inserts a bypassed EQ before Reverb in old presets and keeps saved EQ values while off', async () => {
  const { eq: _eq, ...legacy } = original;
  get.mockResolvedValueOnce({
    presets: { 'Late night': { ...legacy, chain: ['tape', 'reverb', 'distortion', 'pitch'] } },
  });
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const migrated = library.pick('m:Late night')!;
  expect(migrated.chain).toEqual(['tape', 'eq', 'reverb', 'distortion', 'pitch', 'clipper']);
  expect(migrated.eq).toEqual(initEq);

  const edited = { ...migrated, eq: { ...initEq, low: { ...initEq.low, gain: 4, slope: 0.6 } } };
  expect(library.view(edited).unsavedValue).toBe('m:Late night');
  await library.save(edited);
  get.mockResolvedValueOnce({ presets: { 'Late night': edited } });
  await library.load();
  expect(library.pick('m:Late night')).toEqual(edited);
});

it('adds an off clipper to old presets and treats enabling it as a preset edit', async () => {
  const { clipperEnabled, clipperDrive, clipperCeiling, ...legacy } = original;
  get.mockResolvedValueOnce({
    presets: { 'Late night': { ...legacy, chain: ['pitch', 'tape', 'distortion', 'reverb', 'eq'] } },
  });
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const migrated = library.pick('m:Late night')!;
  expect(migrated).toEqual({
    ...legacy,
    chain: ['pitch', 'tape', 'distortion', 'reverb', 'eq', 'clipper'],
    clipperEnabled,
    clipperDrive,
    clipperCeiling,
  });
  const enabled = { ...migrated, clipperEnabled: true };
  expect(library.view(enabled).unsavedValue).toBe('m:Late night');
  await library.save(enabled);
  expect(set).toHaveBeenLastCalledWith({ presets: { 'Late night': enabled } });
});

it('treats a different effect order as an unsaved edit and matches again when restored', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  library.pick('m:Late night');

  const reordered = { ...original, chain: [...original.chain].reverse() };
  expect(library.view(reordered).unsavedValue).toBe('m:Late night');
  expect(library.view(original).unsavedValue).toBeUndefined();
});

it('keeps edits unsaved after a rejected write and allows retrying', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  library.pick('m:Late night');
  const error = new Error('Storage unavailable');
  set.mockRejectedValueOnce(error);

  await expect(library.save(edited)).rejects.toBe(error);
  expect(library.view(edited)).toMatchObject({ selectedValue: 'm:Late night', unsavedValue: 'm:Late night' });
  expect(library.pick('m:Late night')).toEqual(original);

  await library.save(edited);
  expect(library.view(edited).unsavedValue).toBeUndefined();
  expect(set).toHaveBeenLastCalledWith({ presets: { 'Late night': edited } });
});

it('serializes saves without replacing a newer preset selection', async () => {
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();
  const pendingWrite = Promise.withResolvers<void>();
  set.mockReturnValueOnce(pendingWrite.promise);

  const firstSave = library.save(original, 'First');
  const secondSave = library.save(edited, 'Second');
  const current = library.pick('b:nightcore')!;
  await Promise.resolve();
  expect(set).toHaveBeenCalledTimes(1);
  pendingWrite.resolve();
  await Promise.all([firstSave, secondSave]);

  expect(set).toHaveBeenLastCalledWith({ presets: { 'Late night': original, First: original, Second: edited } });
  expect(library.view(current).selectedValue).toBe('b:nightcore');
});
