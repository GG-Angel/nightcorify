import * as v from 'valibot';

export const limits = {
  speed: { min: 0.5, max: 2, step: 0.01 },
  pitch: { min: -12, max: 12, step: 1 },
  reverb: { min: 0, max: 100, step: 1 },
  reverbDecay: { min: 0.5, max: 8, step: 0.1 },
  // The tape's low-pass cutoff in kHz; 20 is fully open.
  tapeTone: { min: 2.5, max: 20, step: 0.1 },
  tapeWow: { min: 0, max: 100, step: 1 },
  delay: { min: 0, max: 100, step: 1 },
  delayTime: { min: 0.05, max: 1, step: 0.01 },
  // Stops short of 100%, where echoes never die out and pile up into clipping.
  delayFeedback: { min: 0, max: 90, step: 1 },
};

// The effects in their default signal order; each mix can reorder them.
export const effects = ['tape', 'delay', 'reverb'] as const;
export type Effect = (typeof effects)[number];

export type SettingKey = keyof typeof limits;
export type Settings = Record<SettingKey, number> & { chain: Effect[] };

// The values at which each effect in the chain is transparent; any other value turns it on.
export const effectBypass = {
  reverb: { reverb: 0 },
  tape: { tapeTone: 20, tapeWow: 0 },
  delay: { delay: 0 },
} satisfies Record<Effect, Partial<Record<SettingKey, number>>>;

export const isEffectOn = (effect: Effect, settings: Settings) =>
  Object.entries(effectBypass[effect]).some(([key, value]) => settings[key as SettingKey] !== value);

const dry = {
  reverb: 0,
  reverbDecay: 1.8,
  ...effectBypass.tape,
  delay: 0,
  delayTime: 0.3,
  delayFeedback: 35,
  chain: [...effects],
};

export const initSettings: Settings = { ...dry, speed: 1, pitch: 0 };

export const presets = {
  'sped up': { ...dry, speed: 1.06, pitch: 1 },
  nightcore: { ...dry, speed: 1.26, pitch: 4 },
  'hyper nightcore': { ...dry, speed: 1.5, pitch: 7 },
  slowed: { ...dry, speed: 0.84, pitch: -3, reverb: 28 },
  'ultra slowed': { ...dry, speed: 0.7, pitch: -6, reverb: 45 },
  daycore: { ...dry, speed: 0.8, pitch: -4 },
  nostalgic: { ...dry, speed: 0.89, pitch: -2, reverb: 30, tapeTone: 4.7, tapeWow: 70 },
} satisfies Record<string, Settings>;

const range = ({ min, max }: { min: number; max: number }) => v.pipe(v.number(), v.minValue(min), v.maxValue(max));
const finite = v.pipe(v.number(), v.finite());

export const SettingsSchema = v.object({
  speed: range(limits.speed),
  pitch: range(limits.pitch),
  reverb: range(limits.reverb),
  reverbDecay: range(limits.reverbDecay),
  tapeTone: range(limits.tapeTone),
  tapeWow: range(limits.tapeWow),
  delay: range(limits.delay),
  delayTime: range(limits.delayTime),
  delayFeedback: range(limits.delayFeedback),
  // Every effect exactly once.
  chain: v.pipe(
    v.array(v.picklist(effects)),
    v.check((chain) => chain.length === effects.length && new Set(chain).size === effects.length),
  ),
});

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
