import type { Effect, SettingKey, Settings } from '@/mix/settings';

const percent = (value: number) => `${value}%`;

export const formatSetting = {
  speed: (speed: number) => `${speed.toFixed(2)}x`,
  reverb: percent,
  reverbDecay: (decay: number) => `${decay.toFixed(1)} s`,
  tapeTone: (tone: number) => `${tone.toFixed(1)} kHz`,
  tapeWow: percent,
  delay: percent,
  delayTime: (time: number) => `${Math.round(time * 1000)} ms`,
  delayFeedback: percent,
  pitchShift: (semitones: number) => `${semitones > 0 ? '+' : ''}${semitones} st`,
} satisfies Record<SettingKey, (value: number) => string>;

const summaryKeys: Record<Effect, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  delay: ['delay', 'delayTime'],
  pitch: ['pitchShift'],
};
export const summarizeEffect = (effect: Effect, settings: Settings) =>
  summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(' · ');
