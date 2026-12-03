import * as v from 'valibot';

export const limits = {
  speed: { min: 0.5, max: 2, step: 0.01 },
  reverb: { min: 0, max: 100, step: 1 },
  reverbDecay: { min: 0.5, max: 8, step: 0.1 },
  tapeTone: { min: 2.5, max: 20, step: 0.1 },
  tapeWow: { min: 0, max: 100, step: 1 },
  distortionMix: { min: 0, max: 100, step: 1 },
  distortionPreamp: { min: 0, max: 24, step: 1 },
  distortionDrive: { min: 0, max: 100, step: 1 },
  distortionTone: { min: 0.5, max: 20, step: 0.1 },
  delay: { min: 0, max: 100, step: 1 },
  delayTime: { min: 0.05, max: 1, step: 0.01 },
  delayFeedback: { min: 0, max: 90, step: 1 },
  pitchShift: { min: -12, max: 12, step: 1 },
};

export const effects = ['pitch', 'tape', 'distortion', 'delay', 'reverb'] as const;
export type Effect = (typeof effects)[number];

export type SettingKey = keyof typeof limits;
export const settingKeys = Object.keys(limits) as SettingKey[];
export type Settings = Record<SettingKey, number> & { chain: Effect[]; preservePitch: boolean };

export const effectBypass = {
  reverb: { reverb: 0 },
  tape: { tapeTone: 20, tapeWow: 0 },
  distortion: { distortionMix: 0 },
  delay: { delay: 0 },
  pitch: { pitchShift: 0 },
} satisfies Record<Effect, Partial<Record<SettingKey, number>>>;

export const isEffectOn = (effect: Effect, settings: Settings) =>
  Object.entries(effectBypass[effect]).some(([key, value]) => settings[key as SettingKey] !== value);

export const initSettings: Settings = {
  speed: 1,
  preservePitch: false,
  ...effectBypass.reverb,
  reverbDecay: 1.8,
  ...effectBypass.tape,
  ...effectBypass.distortion,
  distortionPreamp: 0,
  distortionDrive: 40,
  distortionTone: 8,
  ...effectBypass.delay,
  delayTime: 0.3,
  delayFeedback: 35,
  ...effectBypass.pitch,
  chain: [...effects],
};

const range = ({ min, max }: { min: number; max: number }) => v.pipe(v.number(), v.minValue(min), v.maxValue(max));

export const SettingsSchema = v.object({
  speed: range(limits.speed),
  preservePitch: v.boolean(),
  reverb: range(limits.reverb),
  reverbDecay: range(limits.reverbDecay),
  tapeTone: range(limits.tapeTone),
  tapeWow: range(limits.tapeWow),
  distortionMix: v.optional(range(limits.distortionMix), initSettings.distortionMix),
  distortionPreamp: v.optional(range(limits.distortionPreamp), initSettings.distortionPreamp),
  distortionDrive: v.optional(range(limits.distortionDrive), initSettings.distortionDrive),
  distortionTone: v.optional(range(limits.distortionTone), initSettings.distortionTone),
  delay: range(limits.delay),
  delayTime: range(limits.delayTime),
  delayFeedback: range(limits.delayFeedback),
  pitchShift: v.optional(range(limits.pitchShift), 0),
  chain: v.pipe(
    v.array(v.picklist(effects)),
    v.transform((chain): Effect[] => {
      if (chain.includes('distortion')) return chain;
      const legacy: Effect[] = chain.length === 3 && !chain.includes('pitch') ? ['pitch', ...chain] : chain;
      const tapeIndex = legacy.indexOf('tape');
      if (legacy.length !== 4 || tapeIndex < 0 || !legacy.includes('pitch')) return chain;
      return [...legacy.slice(0, tapeIndex + 1), 'distortion', ...legacy.slice(tapeIndex + 1)];
    }),
    v.check((chain) => chain.length === effects.length && new Set(chain).size === effects.length),
  ),
});

export const LimitedSettingsSchema = v.object({ speed: range(limits.speed), preservePitch: v.boolean() });
export type LimitedSettings = v.InferOutput<typeof LimitedSettingsSchema>;
export const initLimitedSettings: LimitedSettings = { speed: 1, preservePitch: false };
