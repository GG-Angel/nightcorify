import * as v from 'valibot';
import { percentPerUnit, semitonesPerOctave } from '@/utils/units';
import { EqSchema, initEq, type EqSettings } from './eq';

export const limits = {
  speed: { min: 0.5, max: 2, step: 0.01 },
  reverb: { min: 0, max: percentPerUnit, step: 1 },
  reverbDecay: { min: 0.5, max: 8, step: 0.1 },
  tapeTone: { min: 2.5, max: 20, step: 0.1 },
  tapeWow: { min: 0, max: percentPerUnit, step: 1 },
  distortionMix: { min: 0, max: percentPerUnit, step: 1 },
  distortionPreamp: { min: 0, max: 24, step: 1 },
  distortionDrive: { min: 0, max: percentPerUnit, step: 1 },
  distortionTone: { min: 0.5, max: 20, step: 0.1 },
  pitchShift: { min: -semitonesPerOctave, max: semitonesPerOctave, step: 1 },
  clipperDrive: { min: 0, max: 24, step: 1 },
  clipperCeiling: { min: -12, max: 0, step: 1 },
};

export const effectId = {
  pitch: 'pitch',
  tape: 'tape',
  distortion: 'distortion',
  eq: 'eq',
  reverb: 'reverb',
  clipper: 'clipper',
} as const;
export const effects = Object.values(effectId);
export type Effect = (typeof effects)[number];
type ImplicitEffect = Exclude<Effect, typeof effectId.eq | typeof effectId.clipper>;

export type SettingKey = keyof typeof limits;
export const settingKeys = Object.keys(limits) as SettingKey[];
export type Settings = Record<SettingKey, number> & {
  chain: Effect[];
  preservePitch: boolean;
  eq: EqSettings;
  clipperEnabled: boolean;
};

export const effectBypass = {
  reverb: { reverb: limits.reverb.min },
  tape: { tapeTone: limits.tapeTone.max, tapeWow: limits.tapeWow.min },
  distortion: { distortionMix: limits.distortionMix.min },
  pitch: { pitchShift: 0 },
} satisfies Record<ImplicitEffect, Partial<Record<SettingKey, number>>>;

export function isEffectOn(effect: Effect, settings: Settings) {
  if (effect === effectId.eq) return settings.eq.enabled;
  if (effect === effectId.clipper) return settings.clipperEnabled;
  return Object.entries(effectBypass[effect]).some(([key, value]) => settings[key as SettingKey] !== value);
}

export const initLimitedSettings: LimitedSettings = { speed: 1, preservePitch: false };

export const initSettings: Settings = {
  ...initLimitedSettings,
  ...effectBypass.reverb,
  reverbDecay: 1.8,
  ...effectBypass.tape,
  ...effectBypass.distortion,
  distortionPreamp: 0,
  distortionDrive: 40,
  distortionTone: 8,
  ...effectBypass.pitch,
  eq: initEq,
  clipperEnabled: false,
  clipperDrive: 6,
  clipperCeiling: -1,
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
  pitchShift: v.optional(range(limits.pitchShift), initSettings.pitchShift),
  eq: v.optional(EqSchema, initEq),
  clipperEnabled: v.optional(v.boolean(), initSettings.clipperEnabled),
  clipperDrive: v.optional(range(limits.clipperDrive), initSettings.clipperDrive),
  clipperCeiling: v.optional(range(limits.clipperCeiling), initSettings.clipperCeiling),
  chain: v.pipe(
    v.array(v.picklist(effects)),
    v.check(
      (chain) =>
        new Set(chain).size === chain.length &&
        effects.every((effect) => effect === effectId.eq || effect === effectId.clipper || chain.includes(effect)),
    ),
    v.transform((chain) => {
      const migrated = [...chain];
      if (!migrated.includes(effectId.eq)) migrated.splice(migrated.indexOf(effectId.reverb), 0, effectId.eq);
      if (!migrated.includes(effectId.clipper)) migrated.push(effectId.clipper);
      return migrated;
    }),
  ),
});

export const LimitedSettingsSchema = v.object({ speed: range(limits.speed), preservePitch: v.boolean() });
export type LimitedSettings = v.InferOutput<typeof LimitedSettingsSchema>;
