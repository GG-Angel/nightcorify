import * as v from 'valibot';
import { percentPerUnit, semitonesPerOctave } from '@/lib/units';
import { EqSchema, eqMatches, initEq, type EqSettings } from './equalizer-settings';
import { numberInRange, type NumberLimits } from '@/lib/number-in-range';

export type SettingKey =
  | 'speed'
  | 'reverb'
  | 'reverbDecay'
  | 'tapeTone'
  | 'tapeWow'
  | 'distortionMix'
  | 'distortionPreamp'
  | 'distortionDrive'
  | 'distortionTone'
  | 'pitchShift'
  | 'clipperDrive'
  | 'clipperCeiling';

const percentSliderLimits: NumberLimits = { min: 0, max: percentPerUnit, step: 1 };

export const limits: Record<SettingKey, NumberLimits> = {
  speed: { min: 0.5, max: 2, step: 0.01 },

  reverb: percentSliderLimits,
  reverbDecay: { min: 0.5, max: 8, step: 0.1 },

  tapeTone: { min: 2.5, max: 20, step: 0.1 },
  tapeWow: percentSliderLimits,

  distortionMix: percentSliderLimits,
  distortionPreamp: { min: 0, max: 24, step: 1 },
  distortionDrive: percentSliderLimits,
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

export type Effect = (typeof effectId)[keyof typeof effectId];
export const effects: Effect[] = Object.values(effectId);

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(limits, key);
}
export const settingKeys: SettingKey[] = Object.keys(limits).filter(isSettingKey);

export type Settings = Record<SettingKey, number> & {
  chain: Effect[];
  preservePitch: boolean;
  eq: EqSettings;
  clipperEnabled: boolean;
};

export interface LimitedSettings {
  speed: number;
  preservePitch: boolean;
}

// The settings each effect takes when it is off. EQ and the clipper have their own enabled flags instead.
interface EffectBypass {
  reverb: Pick<Settings, 'reverb'>;
  tape: Pick<Settings, 'tapeTone' | 'tapeWow'>;
  distortion: Pick<Settings, 'distortionMix'>;
  pitch: Pick<Settings, 'pitchShift'>;
}

export const effectBypass: EffectBypass = {
  reverb: { reverb: limits.reverb.min },
  tape: { tapeTone: limits.tapeTone.max, tapeWow: limits.tapeWow.min },
  distortion: { distortionMix: limits.distortionMix.min },
  pitch: { pitchShift: 0 },
};

export function isEffectOn(effect: Effect, settings: Settings): boolean {
  if (effect === effectId.eq) return settings.eq.enabled;
  if (effect === effectId.clipper) return settings.clipperEnabled;

  return Object.entries(effectBypass[effect]).some(([key, value]) => isSettingKey(key) && settings[key] !== value);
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

export const SettingsSchema: v.GenericSchema<unknown, Settings> = v.object({
  speed: numberInRange(limits.speed),
  preservePitch: v.boolean(),

  reverb: numberInRange(limits.reverb),
  reverbDecay: numberInRange(limits.reverbDecay),

  tapeTone: numberInRange(limits.tapeTone),
  tapeWow: numberInRange(limits.tapeWow),

  distortionMix: v.optional(numberInRange(limits.distortionMix), initSettings.distortionMix),
  distortionPreamp: v.optional(numberInRange(limits.distortionPreamp), initSettings.distortionPreamp),
  distortionDrive: v.optional(numberInRange(limits.distortionDrive), initSettings.distortionDrive),
  distortionTone: v.optional(numberInRange(limits.distortionTone), initSettings.distortionTone),

  pitchShift: v.optional(numberInRange(limits.pitchShift), initSettings.pitchShift),
  eq: v.optional(EqSchema, initEq),

  clipperEnabled: v.optional(v.boolean(), initSettings.clipperEnabled),
  clipperDrive: v.optional(numberInRange(limits.clipperDrive), initSettings.clipperDrive),
  clipperCeiling: v.optional(numberInRange(limits.clipperCeiling), initSettings.clipperCeiling),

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

export const LimitedSettingsSchema: v.GenericSchema<LimitedSettings> = v.object({
  speed: numberInRange(limits.speed),
  preservePitch: v.boolean(),
});

export function limitedSettingsMatch(a: LimitedSettings, b: LimitedSettings): boolean {
  return a.speed === b.speed && a.preservePitch === b.preservePitch;
}

export function settingsMatch(a: Settings, b: Settings): boolean {
  return (
    a.preservePitch === b.preservePitch &&
    a.clipperEnabled === b.clipperEnabled &&
    eqMatches(a.eq, b.eq) &&
    settingKeys.every((key) => a[key] === b[key]) &&
    a.chain.length === b.chain.length &&
    a.chain.every((effect, index) => effect === b.chain[index])
  );
}
