import { initLimitedSettings, initSettings, type Settings } from '@/domain/mix-settings';

const sharedPresets = {
  'sped up': { ...initSettings, speed: 1.06 },
  nightcore: { ...initSettings, speed: 1.26 },
  'hyper nightcore': { ...initSettings, speed: 1.5 },
  slowed: { ...initSettings, speed: 0.84, reverb: 28 },
  'ultra slowed': { ...initSettings, speed: 0.7, reverb: 45 },
} satisfies Record<string, Settings>;

export const presets = {
  ...sharedPresets,
  daycore: { ...initSettings, speed: 0.8 },
  nostalgic: { ...initSettings, speed: 0.89, reverb: 30, tapeTone: 4.7, tapeWow: 70 },
} satisfies Record<string, Settings>;

export const limitedPresets = Object.fromEntries(
  Object.entries(sharedPresets).map(([name, { speed }]) => [name, { ...initLimitedSettings, speed }]),
);
