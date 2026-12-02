import * as v from 'valibot';

export const limits = {
  speed: { min: 0.5, max: 2, step: 0.01 },
  pitch: { min: -12, max: 12, step: 1 },
  reverb: { min: 0, max: 100, step: 1 },
  tape: { min: 0, max: 100, step: 1 },
};

export type Settings = Record<keyof typeof limits, number>;

export const presets = {
  nightcore: { speed: 1.26, pitch: 4, reverb: 0, tape: 0 },
  slowed: { speed: 0.84, pitch: -3, reverb: 28, tape: 0 },
  'ultra slowed': { speed: 0.7, pitch: -6, reverb: 45, tape: 0 },
  daycore: { speed: 0.8, pitch: -4, reverb: 0, tape: 0 },
  nostalgic: { speed: 0.89, pitch: -2, reverb: 30, tape: 70 },
} satisfies Record<string, Settings>;

const range = ({ min, max }: { min: number; max: number }) => v.pipe(v.number(), v.minValue(min), v.maxValue(max));
const finite = v.pipe(v.number(), v.finite());

export const SettingsSchema = v.object({ speed: range(limits.speed), pitch: range(limits.pitch), reverb: range(limits.reverb), tape: range(limits.tape) });

const MixSchema = v.object({ enabled: v.boolean(), settings: SettingsSchema });

export const CommandSchema = v.variant('type', [
  v.object({ type: v.literal('nightcorify:get') }),
  v.object({ type: v.literal('nightcorify:set'), ...MixSchema.entries }),
]);

export const PlayerStateSchema = v.object({
  ...MixSchema.entries,
  phase: v.picklist(['off', 'waiting', 'live', 'loading', 'gesture', 'limited', 'pitch-error', 'audio-error']),
  actual: v.optional(v.object({ speed: finite, pitch: finite })),
});

export type Mix = v.InferOutput<typeof MixSchema>;
export type Command = v.InferOutput<typeof CommandSchema>;
export type PlayerState = v.InferOutput<typeof PlayerStateSchema>;
export type Phase = PlayerState['phase'];

export const defaultMix: Mix = { enabled: false, settings: presets.nightcore };
