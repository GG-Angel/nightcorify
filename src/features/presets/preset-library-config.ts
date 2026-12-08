import type { GenericSchema } from 'valibot';
import { mixMode, type Mode } from '@/domain/player-state';
import {
  initLimitedSettings,
  initSettings,
  limitedSettingsMatch,
  LimitedSettingsSchema,
  settingsMatch,
  SettingsSchema,
  type LimitedSettings,
  type Settings,
} from '@/domain/mix-settings';
import { limitedPresets, presets } from './built-in-presets';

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
