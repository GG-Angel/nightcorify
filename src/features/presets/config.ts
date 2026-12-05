import type { GenericSchema } from 'valibot';
import { limitedPresets, presets } from '@/domain/built-in-presets';
import {
  initLimitedSettings,
  initSettings,
  limitedSettingsMatch,
  LimitedSettingsSchema,
  settingsMatch,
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
  matches: settingsMatch,
};

export const limitedPresetConfig: PresetConfig<LimitedSettings> = {
  initial: initLimitedSettings,
  builtins: limitedPresets,
  schema: LimitedSettingsSchema,
  storageKey: 'userPresetsLimited',
  matches: limitedSettingsMatch,
};
