import * as v from 'valibot';

export const limits = {
  speed: { min: 0.5, max: 2, step: 0.01 },
  pitch: { min: -12, max: 12, step: 1 },
  reverb: { min: 0, max: 100, step: 1 },
  reverbDecay: { min: 0.5, max: 8, step: 0.1 },
  tapeTone: { min: 2.5, max: 20, step: 0.1 },
  tapeWow: { min: 0, max: 100, step: 1 },
  delay: { min: 0, max: 100, step: 1 },
  delayTime: { min: 0.05, max: 1, step: 0.01 },
  delayFeedback: { min: 0, max: 90, step: 1 },
};

export const effects = ['tape', 'delay', 'reverb'] as const;
export type Effect = (typeof effects)[number];

export type SettingKey = keyof typeof limits;
export const settingKeys = Object.keys(limits) as SettingKey[];
export type Settings = Record<SettingKey, number> & { chain: Effect[] };

export const effectBypass = {
  reverb: { reverb: 0 },
  tape: { tapeTone: 20, tapeWow: 0 },
  delay: { delay: 0 },
} satisfies Record<Effect, Partial<Record<SettingKey, number>>>;

export const isEffectOn = (effect: Effect, settings: Settings) =>
  Object.entries(effectBypass[effect]).some(([key, value]) => settings[key as SettingKey] !== value);

const dry = {
  ...effectBypass.reverb,
  reverbDecay: 1.8,
  ...effectBypass.tape,
  ...effectBypass.delay,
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

export const speedLinkedPitch = (speed: number) => (speed > 0 ? 12 * Math.log2(speed) : 0);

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
  chain: v.pipe(
    v.array(v.picklist(effects)),
    v.check((chain) => chain.length === effects.length && new Set(chain).size === effects.length),
  ),
});

export const LimitedSettingsSchema = v.object({ speed: range(limits.speed), preservePitch: v.boolean() });
export type LimitedSettings = v.InferOutput<typeof LimitedSettingsSchema>;
export const initLimitedSettings: LimitedSettings = { speed: 1, preservePitch: true };

export const limitedPresets = Object.fromEntries(
  (['sped up', 'nightcore', 'hyper nightcore', 'slowed', 'ultra slowed'] as const).map((name) => [
    name,
    { speed: presets[name].speed, preservePitch: false },
  ]),
);

const MixSchema = v.variant('mode', [
  v.object({ enabled: v.boolean(), mode: v.literal('full'), settings: SettingsSchema }),
  v.object({ enabled: v.boolean(), mode: v.literal('limited'), settings: LimitedSettingsSchema }),
]);

const PitchMethodSchema = v.picklist(['speed-linked', 'independent']);
const PitchEditSchema = v.object({
  method: v.optional(PitchMethodSchema),
  preserve: v.optional(v.boolean()),
});
export type PitchEdit = v.InferOutput<typeof PitchEditSchema>;
export const defaultPitch = { method: 'speed-linked', preserve: true, available: false } as const;

export const CommandSchema = v.union([
  v.object({ type: v.literal('nightcorify:get') }),
  v.intersect([v.object({ type: v.literal('nightcorify:set'), pitchEdit: v.optional(PitchEditSchema) }), MixSchema]),
]);

export const PlayerStateSchema = v.intersect([
  MixSchema,
  v.object({
    phase: v.picklist(['off', 'waiting', 'live', 'loading', 'gesture', 'pitch-error', 'audio-error']),
    actual: v.optional(v.object({ speed: finite, pitch: finite })),
    pitch: v.optional(v.object({ method: PitchMethodSchema, preserve: v.boolean(), available: v.boolean() })),
  }),
]);

export type Mix = v.InferOutput<typeof MixSchema>;
export type Mode = Mix['mode'];
export type Command = v.InferOutput<typeof CommandSchema>;
export type PlayerState = v.InferOutput<typeof PlayerStateSchema>;
export type Phase = PlayerState['phase'];

export const defaultMix = { enabled: false, mode: 'full', settings: presets.nightcore } satisfies Mix;
