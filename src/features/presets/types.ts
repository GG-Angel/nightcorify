import type { LimitedSettings, Settings } from '@/domain/settings';

export type SavedPreset<T> = { name: string; settings: T };
export type PresetName = { name: string; duplicateNumber?: number };

export type ExportPreset = PresetName & { id: string } & (
    { mode: 'full'; settings: Settings } | { mode: 'limited'; settings: LimitedSettings }
  );
