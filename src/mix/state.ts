import * as v from 'valibot';
import { presets } from './built-in-presets';
import { LimitedSettingsSchema, SettingsSchema } from './settings';

export const MixSchema = v.variant('mode', [
  v.object({ enabled: v.boolean(), mode: v.literal('full'), settings: SettingsSchema }),
  v.object({ enabled: v.boolean(), mode: v.literal('limited'), settings: LimitedSettingsSchema }),
]);

export const PlayerStatusSchema = v.object({
  phase: v.picklist(['off', 'waiting', 'live', 'gesture', 'audio-error', 'pitch-loading', 'pitch-error', 'eq-error']),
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

export const defaultMix = { enabled: false, mode: 'full', settings: presets.nightcore } satisfies Mix;
