export const limits = {
  speed: { min: 0.5, max: 2, step: 0.01 },
  pitch: { min: -12, max: 12, step: 1 },
  reverb: { min: 0, max: 100, step: 1 },
};

export type Settings = Record<keyof typeof limits, number>;

export const presets = {
  nightcore: { speed: 1.26, pitch: 4, reverb: 0 },
  slowed: { speed: 0.84, pitch: -3, reverb: 28 },
  reverb: { speed: 1, pitch: 0, reverb: 42 },
} satisfies Record<string, Settings>;

const phases = ['off', 'waiting', 'live', 'loading', 'gesture', 'limited', 'pitch-error', 'audio-error'] as const;
export type Phase = typeof phases[number];

export interface Mix {
  enabled: boolean;
  settings: Settings;
}

export interface PlayerState extends Mix {
  phase: Phase;
  actual?: { speed: number; pitch: number };
}

export type Command = { type: 'nightcorify:get' } | ({ type: 'nightcorify:set' } & Mix);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMix(value: Record<string, unknown>): value is Record<string, unknown> & Mix {
  const { enabled, settings } = value;
  return typeof enabled === 'boolean' && isRecord(settings) &&
    Object.entries(limits).every(([key, { min, max }]) => {
      const number = settings[key];
      return typeof number === 'number' && Number.isFinite(number) && number >= min && number <= max;
    });
}

export function isCommand(value: unknown): value is Command {
  return isRecord(value) &&
    (value.type === 'nightcorify:get' || (value.type === 'nightcorify:set' && isMix(value)));
}

export function isPlayerState(value: unknown): value is PlayerState {
  const allowedPhases: readonly unknown[] = phases;
  if (!isRecord(value) || !isMix(value) || !allowedPhases.includes(value.phase)) return false;
  const { actual } = value;
  return actual === undefined || (isRecord(actual) &&
    typeof actual.speed === 'number' && Number.isFinite(actual.speed) &&
    typeof actual.pitch === 'number' && Number.isFinite(actual.pitch));
}
