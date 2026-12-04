import type { LimitedSettings, Settings } from '@/model/settings';

export type ExportPreset =
  { name: string; mode: 'full'; settings: Settings } | { name: string; mode: 'limited'; settings: LimitedSettings };
