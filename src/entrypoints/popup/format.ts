import type { Effect, Phase, PlayerState, SettingKey, Settings } from '../../settings';

export const formatSetting = {
  speed: (speed: number) => `${speed.toFixed(2)}x`,
  pitch: (pitch: number) => `${pitch > 0 ? '+' : ''}${Number(pitch.toFixed(1))} st`,
  reverb: (reverb: number) => `${reverb}%`,
  reverbDecay: (decay: number) => `${decay.toFixed(1)} s`,
  tapeTone: (tone: number) => `${tone.toFixed(1)} kHz`,
  tapeWow: (wow: number) => `${wow}%`,
  delay: (delay: number) => `${delay}%`,
  delayTime: (time: number) => `${Math.round(time * 1000)} ms`,
  delayFeedback: (feedback: number) => `${feedback}%`,
} satisfies Record<SettingKey, (value: number) => string>;

// The key values a closed effect unit shows on its row.
export const summarizeEffect: Record<Effect, (settings: Settings) => string> = {
  reverb: ({ reverb, reverbDecay }) => `${formatSetting.reverb(reverb)} · ${formatSetting.reverbDecay(reverbDecay)}`,
  tape: ({ tapeTone, tapeWow }) => `${formatSetting.tapeTone(tapeTone)} · ${formatSetting.tapeWow(tapeWow)}`,
  delay: ({ delay, delayTime }) => `${formatSetting.delay(delay)} · ${formatSetting.delayTime(delayTime)}`,
};

const statusTextByPhase: Record<Phase, string> = {
  off: 'Bypassed. Pick a preset or press power.',
  waiting: 'Effects armed. Start audio or video in this tab.',
  live: 'Live on this tab.',
  gesture: 'Click the page once to unlock pitch and reverb.',
  loading: 'Loading the effect processors…',
  limited: 'Stream limits pitch and effects.',
  'pitch-error': 'Independent pitch unavailable.',
  'audio-error': 'Audio effects unavailable for this player.',
};

// In these phases the tab plays something other than the requested mix, so the status says what it actually plays.
const degradedPhases = new Set<Phase>(['limited', 'pitch-error', 'audio-error']);

export function describePlayerState({ phase, actual, settings }: PlayerState) {
  if (actual && phase === 'live' && actual.speed !== settings.speed)
    return `Live. Player set to ${formatSetting.speed(actual.speed)}.`;
  if (actual && degradedPhases.has(phase)) {
    return `${statusTextByPhase[phase]} ${formatSetting.speed(actual.speed)} / ${formatSetting.pitch(actual.pitch)}.`;
  }
  return statusTextByPhase[phase];
}
