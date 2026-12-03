import { beforeEach, expect, it, vi } from 'vitest';
import { initSettings, type Settings } from '@/mix/settings';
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

it.each([
  [
    ['reverb', 'tape', 'delay'],
    ['pitch', 'reverb', 'tape', 'distortion', 'delay'],
  ],
  [
    ['reverb', 'tape', 'pitch', 'delay'],
    ['reverb', 'tape', 'distortion', 'pitch', 'delay'],
  ],
])('inserts bypassed Distortion without changing the saved order for %j', async (chain, migratedChain) => {
  const {
    chain: _chain,
    pitchShift: _pitchShift,
    distortionMix: _mix,
    distortionDrive: _drive,
    distortionTone: _tone,
    ...legacy
  } = original;
  get.mockResolvedValueOnce({ presets: { 'Late night': { ...legacy, chain } } });
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();

  expect(library.pick('m:Late night')).toEqual({ ...original, distortionMix: 0, chain: migratedChain });
});

it('loads a saved Distortion preset without a Preamp setting at unity gain', async () => {
  const { distortionPreamp: _preamp, ...legacy } = { ...original, distortionMix: 35 };
  get.mockResolvedValueOnce({ presets: { 'Late night': legacy } });
  const library = new PresetLibrary(fullPresetConfig);
  await library.load();

  expect(library.pick('m:Late night')).toEqual({ ...legacy, distortionPreamp: 0 });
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
