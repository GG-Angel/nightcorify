import {
  initLimitedSettings,
  initSettings,
  type LimitedSettings,
  LimitedSettingsSchema,
  limitedSettingsMatch,
  type Settings,
  SettingsSchema,
  settingsMatch,
} from '@nightcorify/formats/domain/mix-settings';
import { type Mode, mixMode } from '@nightcorify/formats/domain/player-state';
import { limitedPresets, presets } from '@nightcorify/formats/presets/built-in-presets';
import type { GenericSchema } from 'valibot';

export interface PresetConfig<T> {
  initial: T;
  initialOption?: string;
  builtins: Record<string, T>;
  schema: GenericSchema<unknown, T>;
  mode: Mode;
  matches: (a: T, b: T) => boolean;
}

export const fullPresetConfig: PresetConfig<Settings> = {
  initial: initSettings,
  initialOption: 'init',
  builtins: presets,
  schema: SettingsSchema,
  mode: mixMode.full,
  matches: settingsMatch,
};

export const limitedPresetConfig: PresetConfig<LimitedSettings> = {
  initial: initLimitedSettings,
  builtins: limitedPresets,
  schema: LimitedSettingsSchema,
  mode: mixMode.limited,
  matches: limitedSettingsMatch,
};
