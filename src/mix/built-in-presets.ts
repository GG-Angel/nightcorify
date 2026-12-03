import { initSettings, type Settings } from './settings';

export const presets = {
  'sped up': { ...initSettings, speed: 1.06 },
  nightcore: { ...initSettings, speed: 1.26 },
  'hyper nightcore': { ...initSettings, speed: 1.5 },
  slowed: { ...initSettings, speed: 0.84, reverb: 28 },
  'ultra slowed': { ...initSettings, speed: 0.7, reverb: 45 },
  daycore: { ...initSettings, speed: 0.8 },
  nostalgic: { ...initSettings, speed: 0.89, reverb: 30, tapeTone: 4.7, tapeWow: 70 },
} satisfies Record<string, Settings>;

export const limitedPresets = Object.fromEntries(
  (['sped up', 'nightcore', 'hyper nightcore', 'slowed', 'ultra slowed'] as const).map((name) => [
    name,
    { speed: presets[name].speed, preservePitch: false },
  ]),
);
