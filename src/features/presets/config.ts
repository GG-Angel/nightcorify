import type { GenericSchema } from 'valibot';
import { limitedPresets, presets } from '@/domain/built-in-presets';
import { eqMatches } from '@/domain/eq-settings';
import {
  initLimitedSettings,
  initSettings,
  LimitedSettingsSchema,
  settingKeys,
  SettingsSchema,
  type LimitedSettings,
  type Settings,
} from '@/domain/settings';

export type PresetConfig<T> = {
  initial: T;
  initialOption?: string;
  builtins: Record<string, T>;
  schema: GenericSchema<unknown, T>;
  storageKey: string;
  matches: (a: T, b: T) => boolean;
};

export const fullPresetConfig: PresetConfig<Settings> = {
  initial: initSettings,
  initialOption: 'init',
  builtins: presets,
  schema: SettingsSchema,
  storageKey: 'userPresetsFull',
  matches: (a, b) =>
    a.preservePitch === b.preservePitch &&
    a.clipperEnabled === b.clipperEnabled &&
    eqMatches(a.eq, b.eq) &&
    settingKeys.every((key) => a[key] === b[key]) &&
    a.chain.join() === b.chain.join(),
};

export const limitedPresetConfig: PresetConfig<LimitedSettings> = {
  initial: initLimitedSettings,
  builtins: limitedPresets,
  schema: LimitedSettingsSchema,
  storageKey: 'userPresetsLimited',
  matches: (a, b) => a.speed === b.speed && a.preservePitch === b.preservePitch,
};
