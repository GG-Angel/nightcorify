import * as v from 'valibot';
import { EqSchema, initEq, type EqSettings } from './eq';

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
  pitchShift: { min: -12, max: 12, step: 1 },
};

export const effects = ['pitch', 'tape', 'distortion', 'eq', 'reverb'] as const;
export type Effect = (typeof effects)[number];
type ImplicitEffect = Exclude<Effect, 'eq'>;

export type SettingKey = keyof typeof limits;
export const settingKeys = Object.keys(limits) as SettingKey[];
export type Settings = Record<SettingKey, number> & { chain: Effect[]; preservePitch: boolean; eq: EqSettings };

export const effectBypass = {
  reverb: { reverb: 0 },
  tape: { tapeTone: 20, tapeWow: 0 },
  distortion: { distortionMix: 0 },
  pitch: { pitchShift: 0 },
} satisfies Record<ImplicitEffect, Partial<Record<SettingKey, number>>>;

export const isEffectOn = (effect: Effect, settings: Settings) =>
  effect === 'eq'
    ? settings.eq.enabled
    : Object.entries(effectBypass[effect]).some(([key, value]) => settings[key as SettingKey] !== value);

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
  ...effectBypass.pitch,
  eq: initEq,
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
  pitchShift: v.optional(range(limits.pitchShift), 0),
  eq: v.optional(EqSchema, initEq),
  chain: v.pipe(
    v.array(v.picklist(effects)),
    v.check(
      (chain) =>
        new Set(chain).size === chain.length &&
        (chain.length === effects.length || (chain.length === effects.length - 1 && !chain.includes('eq'))),
    ),
    v.transform((chain) => {
      if (chain.includes('eq')) return chain;
      const index = chain.indexOf('reverb');
      return [...chain.slice(0, index), 'eq' as const, ...chain.slice(index)];
    }),
  ),
});

export const LimitedSettingsSchema = v.object({ speed: range(limits.speed), preservePitch: v.boolean() });
export type LimitedSettings = v.InferOutput<typeof LimitedSettingsSchema>;
export const initLimitedSettings: LimitedSettings = { speed: 1, preservePitch: false };
