import * as v from 'valibot';
import { percentPerUnit } from '@/lib/units';
import { eqEntries, eqMatches, initEq, type EqSettings } from './equalizer-settings';
import { numberInRange, type NumberLimits } from '@/lib/number-in-range';

// Reverb and EQ units are expensive to run, so the chain has a hard cap.
export const maxChainLength = 8;

export const effectType = {
  tape: 'tape',
  distortion: 'distortion',
  eq: 'eq',
  reverb: 'reverb',
  clipper: 'clipper',
} as const;
export type EffectType = (typeof effectType)[keyof typeof effectType];
export const effectTypes: EffectType[] = Object.values(effectType);

interface UnitFields {
  id: string;
  on: boolean;
}
export interface TapeUnit extends UnitFields {
  type: typeof effectType.tape;
  tone: number;
  wow: number;
}
export interface DistortionUnit extends UnitFields {
  type: typeof effectType.distortion;
  preamp: number;
  drive: number;
  tone: number;
  mix: number;
}
export interface EqUnit extends UnitFields, EqSettings {
  type: typeof effectType.eq;
}
export interface ReverbUnit extends UnitFields {
  type: typeof effectType.reverb;
  mix: number;
  decay: number;
}
export interface ClipperUnit extends UnitFields {
  type: typeof effectType.clipper;
  drive: number;
  ceiling: number;
}
export type EffectUnit = TapeUnit | DistortionUnit | EqUnit | ReverbUnit | ClipperUnit;

const percentLimits: NumberLimits = { min: 0, max: percentPerUnit, step: 1 };

export const speedLimits: NumberLimits = { min: 0.5, max: 2, step: 0.01 };

type UnitSettingKey<U> = Exclude<keyof U, keyof UnitFields | 'type'>;
export type UnitLimits = {
  [U in Exclude<EffectUnit, EqUnit> as U['type']]: Record<UnitSettingKey<U>, NumberLimits>;
};

export const unitLimits: UnitLimits = {
  tape: { tone: { min: 2.5, max: 20, step: 0.1 }, wow: percentLimits },
  distortion: {
    preamp: { min: 0, max: 24, step: 1 },
    drive: percentLimits,
    tone: { min: 0.5, max: 20, step: 0.1 },
    mix: percentLimits,
  },
  reverb: { mix: percentLimits, decay: { min: 0.5, max: 8, step: 0.1 } },
  clipper: { drive: { min: 0, max: 24, step: 1 }, ceiling: { min: -12, max: 0, step: 1 } },
};

export interface LimitedSettings {
  speed: number;
  preservePitch: boolean;
}
export interface Settings extends LimitedSettings {
  chain: EffectUnit[];
}

export const unitDefaults: { [U in EffectUnit as U['type']]: Omit<U, keyof UnitFields> } = {
  tape: { type: effectType.tape, tone: 10.7, wow: 30 },
  distortion: { type: effectType.distortion, preamp: 0, drive: 40, tone: 8, mix: 35 },
  eq: { type: effectType.eq, ...initEq },
  reverb: { type: effectType.reverb, mix: 30, decay: 1.8 },
  clipper: { type: effectType.clipper, drive: 6, ceiling: -1 },
};

export function newUnit(type: EffectType, chain: readonly EffectUnit[]): EffectUnit {
  const taken = new Set(chain.map(({ id }) => id));
  let number = 1;
  while (taken.has(`${type}-${number}`)) number++;
  return { ...unitDefaults[type], id: `${type}-${number}`, on: true };
}

export const initLimitedSettings: LimitedSettings = { speed: 1, preservePitch: false };
export const initSettings: Settings = { ...initLimitedSettings, chain: [] };

// Unit ids also name DOM elements, so they stay simple enough to use in selectors.
export const UnitIdSchema: v.GenericSchema<string> = v.pipe(v.string(), v.regex(/^[a-z]+-[1-9]\d{0,3}$/));
const unitFields = { id: UnitIdSchema, on: v.boolean() };
const { tape, distortion, reverb, clipper } = unitLimits;

const UnitSchema = v.variant('type', [
  v.object({
    ...unitFields,
    type: v.literal(effectType.tape),
    tone: numberInRange(tape.tone),
    wow: numberInRange(tape.wow),
  }),
  v.object({
    ...unitFields,
    type: v.literal(effectType.distortion),
    preamp: numberInRange(distortion.preamp),
    drive: numberInRange(distortion.drive),
    tone: numberInRange(distortion.tone),
    mix: numberInRange(distortion.mix),
  }),
  v.object({ ...unitFields, type: v.literal(effectType.eq), ...eqEntries }),
  v.object({
    ...unitFields,
    type: v.literal(effectType.reverb),
    mix: numberInRange(reverb.mix),
    decay: numberInRange(reverb.decay),
  }),
  v.object({
    ...unitFields,
    type: v.literal(effectType.clipper),
    drive: numberInRange(clipper.drive),
    ceiling: numberInRange(clipper.ceiling),
  }),
]);

const limitedEntries = { speed: numberInRange(speedLimits), preservePitch: v.boolean() };

export const SettingsSchema: v.GenericSchema<unknown, Settings> = v.object({
  ...limitedEntries,
  chain: v.pipe(
    v.array(UnitSchema),
    v.maxLength(maxChainLength),
    v.check((chain) => new Set(chain.map(({ id }) => id)).size === chain.length),
  ),
});

export const LimitedSettingsSchema: v.GenericSchema<LimitedSettings> = v.object(limitedEntries);

export function limitedSettingsMatch(a: LimitedSettings, b: LimitedSettings): boolean {
  return a.speed === b.speed && a.preservePitch === b.preservePitch;
}

// Units match on their settings alone: an id only tells units apart within one chain.
function unitsMatch(a: EffectUnit, b: EffectUnit | undefined): boolean {
  if (a.type === effectType.eq) return b?.type === effectType.eq && a.on === b.on && eqMatches(a, b);
  return b !== undefined && Object.entries(a).every(([key, value]) => key === 'id' || value === Reflect.get(b, key));
}

export function settingsMatch(a: Settings, b: Settings): boolean {
  return (
    limitedSettingsMatch(a, b) &&
    a.chain.length === b.chain.length &&
    a.chain.every((unit, index) => unitsMatch(unit, b.chain[index]))
  );
}
