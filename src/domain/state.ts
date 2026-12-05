import * as v from 'valibot';
import { presets } from './built-in-presets';
import { LimitedSettingsSchema, SettingsSchema } from './settings';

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

export const presetIdSchema = v.pipe(v.string(), v.uuid());
const mixFields = { enabled: v.boolean(), userPresetId: v.optional(presetIdSchema) };

export const MixSchema = v.variant('mode', [
  v.object({ ...mixFields, mode: v.literal(mixMode.full), settings: SettingsSchema }),
  v.object({ ...mixFields, mode: v.literal(mixMode.limited), settings: LimitedSettingsSchema }),
]);

export const PlayerStatusSchema = v.object({
  phase: v.picklist(Object.values(playerPhase)),
  actual: v.optional(
    v.object({
      speed: v.pipe(v.number(), v.finite()),
      sampleRate: v.optional(v.pipe(v.number(), v.finite(), v.minValue(1))),
    }),
  ),
});

export type Mix = v.InferOutput<typeof MixSchema>;
export type Mode = Mix['mode'];
export type PlayerState = Mix & v.InferOutput<typeof PlayerStatusSchema>;
export type Phase = PlayerState['phase'];

export const defaultMix = { enabled: false, mode: mixMode.full, settings: presets.nightcore } satisfies Mix;
