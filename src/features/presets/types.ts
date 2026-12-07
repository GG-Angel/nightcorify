import type { LimitedSettings, Settings } from '@/domain/settings';

export type SavedPreset<T> = { name: string; settings: T };
export type PresetName = { name: string; duplicateNumber?: number };

export type PresetFileEntry =
  { mode: 'full'; name: string; settings: Settings } | { mode: 'limited'; name: string; settings: LimitedSettings };

export type ManagedPreset = PresetFileEntry & PresetName & { id: string; key: string };
