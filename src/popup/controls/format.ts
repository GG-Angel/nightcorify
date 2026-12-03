import type { Effect, SettingKey, Settings } from '@/mix/settings';

const percent = (value: number) => `${value}%`;
const kilohertz = (value: number) => `${value.toFixed(1)} kHz`;

export const formatSetting = {
  speed: (speed: number) => `${speed.toFixed(2)}x`,
  reverb: percent,
  reverbDecay: (decay: number) => `${decay.toFixed(1)} s`,
  tapeTone: kilohertz,
  tapeWow: percent,
  distortionMix: percent,
  distortionPreamp: (db: number) => `${db > 0 ? '+' : ''}${db} dB`,
  distortionDrive: percent,
  distortionTone: kilohertz,
  delay: percent,
  delayTime: (time: number) => `${Math.round(time * 1000)} ms`,
  delayFeedback: percent,
  pitchShift: (semitones: number) => `${semitones > 0 ? '+' : ''}${semitones} st`,
} satisfies Record<SettingKey, (value: number) => string>;

const summaryKeys: Record<Effect, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  distortion: ['distortionDrive', 'distortionMix'],
  delay: ['delay', 'delayTime'],
  pitch: ['pitchShift'],
};
export const summarizeEffect = (effect: Effect, settings: Settings) =>
  summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(' · ');
