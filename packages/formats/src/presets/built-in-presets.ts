import {
  initLimitedSettings,
  initSettings,
  unitDefaults,
  type LimitedSettings,
  type Settings,
} from '../domain/mix-settings';

type SharedPresetName = 'sped up' | 'nightcore' | 'hyper nightcore' | 'slowed' | 'ultra slowed';
type FullPresetName = SharedPresetName | 'daycore' | 'nostalgic';

const reverb = (mix: number) => ({ ...unitDefaults.reverb, id: 'reverb-1', on: true, mix });

const sharedPresets: Record<SharedPresetName, Settings> = {
  'sped up': { ...initSettings, speed: 1.06 },
  nightcore: { ...initSettings, speed: 1.26 },
  'hyper nightcore': { ...initSettings, speed: 1.5 },
  slowed: { ...initSettings, speed: 0.84, chain: [reverb(28)] },
  'ultra slowed': { ...initSettings, speed: 0.7, chain: [reverb(45)] },
};

export const presets: Record<FullPresetName, Settings> = {
  ...sharedPresets,
  daycore: { ...initSettings, speed: 0.8 },
  nostalgic: {
    ...initSettings,
    speed: 0.89,
    chain: [{ ...unitDefaults.tape, id: 'tape-1', on: true, tone: 4.7, wow: 70 }, reverb(30)],
  },
};

export const limitedPresets: Record<string, LimitedSettings> = Object.fromEntries(
  Object.entries(sharedPresets).map(([name, { speed }]) => [name, { ...initLimitedSettings, speed }]),
);
