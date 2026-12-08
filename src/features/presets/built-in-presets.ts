import { initLimitedSettings, initSettings, type LimitedSettings, type Settings } from '@/domain/mix-settings';

type SharedPresetName = 'sped up' | 'nightcore' | 'hyper nightcore' | 'slowed' | 'ultra slowed';
type FullPresetName = SharedPresetName | 'daycore' | 'nostalgic';

const sharedPresets: Record<SharedPresetName, Settings> = {
  'sped up': { ...initSettings, speed: 1.06 },
  nightcore: { ...initSettings, speed: 1.26 },
  'hyper nightcore': { ...initSettings, speed: 1.5 },
  slowed: { ...initSettings, speed: 0.84, reverb: 28 },
  'ultra slowed': { ...initSettings, speed: 0.7, reverb: 45 },
};

export const presets: Record<FullPresetName, Settings> = {
  ...sharedPresets,
  daycore: { ...initSettings, speed: 0.8 },
  nostalgic: { ...initSettings, speed: 0.89, reverb: 30, tapeTone: 4.7, tapeWow: 70 },
};

export const limitedPresets: Record<string, LimitedSettings> = Object.fromEntries(
  Object.entries(sharedPresets).map(([name, { speed }]) => [name, { ...initLimitedSettings, speed }]),
);
