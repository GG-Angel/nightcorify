import * as v from 'valibot';
import { LimitedSettingsSchema, SettingsSchema, type LimitedSettings, type Settings } from './mix-settings';

export type EditMix = (edit: (mix: Mix) => Mix) => void;

export const mixMode = { full: 'full', limited: 'limited' } as const;
export const playerPhase = {
  off: 'off',
  waiting: 'waiting',
  live: 'live',
  gesture: 'gesture',
  audioError: 'audio-error',
  pitchLoading: 'pitch-loading',
  pitchError: 'pitch-error',
  eqError: 'eq-error',
} as const;

export type Mode = (typeof mixMode)[keyof typeof mixMode];
export type Phase = (typeof playerPhase)[keyof typeof playerPhase];

interface MixFields {
  enabled: boolean;
  userPresetId?: string | undefined;
}
export interface FullMix extends MixFields {
  mode: typeof mixMode.full;
  settings: Settings;
}
export interface LimitedMix extends MixFields {
  mode: typeof mixMode.limited;
  settings: LimitedSettings;
}
export type Mix = FullMix | LimitedMix;

export interface PlayerStatus {
  phase: Phase;
  actual?: { speed: number; sampleRate?: number | undefined } | undefined;
}
export type PlayerState = Mix & PlayerStatus;

export const presetIdSchema: v.GenericSchema<string> = v.pipe(v.string(), v.uuid());
const mixFields = { enabled: v.boolean(), userPresetId: v.optional(presetIdSchema) };

export const MixSchema: v.GenericSchema<unknown, Mix> = v.variant('mode', [
  v.object({ ...mixFields, mode: v.literal(mixMode.full), settings: SettingsSchema }),
  v.object({ ...mixFields, mode: v.literal(mixMode.limited), settings: LimitedSettingsSchema }),
]);

export const PlayerStatusSchema: v.GenericSchema<PlayerStatus> = v.object({
  phase: v.picklist(Object.values(playerPhase)),
  actual: v.optional(
    v.object({
      speed: v.pipe(v.number(), v.finite()),
      sampleRate: v.optional(v.pipe(v.number(), v.finite(), v.minValue(1))),
    }),
  ),
});
