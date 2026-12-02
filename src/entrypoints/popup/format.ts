import type { Effect, Phase, PlayerState, SettingKey, Settings } from '@/utils/settings';

const percent = (value: number) => `${value}%`;

export const formatSetting = {
  speed: (speed: number) => `${speed.toFixed(2)}x`,
  pitch: (pitch: number) => `${pitch > 0 ? '+' : ''}${Number(pitch.toFixed(1))} st`,
  reverb: percent,
  reverbDecay: (decay: number) => `${decay.toFixed(1)} s`,
  tapeTone: (tone: number) => `${tone.toFixed(1)} kHz`,
  tapeWow: percent,
  delay: percent,
  delayTime: (time: number) => `${Math.round(time * 1000)} ms`,
  delayFeedback: percent,
} satisfies Record<SettingKey, (value: number) => string>;

const summaryKeys: Record<Effect, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  delay: ['delay', 'delayTime'],
};
export const summarizeEffect = (effect: Effect, settings: Settings) =>
  summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(' · ');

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

const degradedPhases = new Set<Phase>(['limited', 'pitch-error', 'audio-error']);

export function describePlayerState({ phase, actual, settings }: PlayerState) {
  if (actual && phase === 'live' && actual.speed !== settings.speed)
    return `Live. Player set to ${formatSetting.speed(actual.speed)}.`;
  if (actual && degradedPhases.has(phase)) {
    return `${statusTextByPhase[phase]} ${formatSetting.speed(actual.speed)} / ${formatSetting.pitch(actual.pitch)}.`;
  }
  return statusTextByPhase[phase];
}
