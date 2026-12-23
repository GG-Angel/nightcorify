import type { LimitedSettings, Settings } from '../domain/mix-settings';

export interface SavedPreset<T> {
  name: string;
  settings: T;
}
export type PresetSnapshot<T> = Record<string, SavedPreset<T>>;
export interface PresetName {
  name: string;
  duplicateNumber?: number | undefined;
}

export type PresetFileEntry =
  | { mode: 'full'; name: string; settings: Settings }
  | { mode: 'limited'; name: string; settings: LimitedSettings };

export type ManagedPreset = PresetFileEntry & PresetName & { id: string; key: string };
