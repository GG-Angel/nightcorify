import type { SettingKey } from '@/domain/mix-settings';

const percent = (value: number) => `${value}%`;
const tenths = (value: number) => value.toFixed(1);
const kilohertz = (value: number) => `${tenths(value)} kHz`;
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;
const speedDecimalPlaces = 2;

export const formatDecibels = (db: number) => `${signed(db)} dB`;

export const formatSetting = {
  speed: (speed: number) => `${speed.toFixed(speedDecimalPlaces)}x`,
  reverb: percent,
  reverbDecay: (decay: number) => `${tenths(decay)} s`,
  tapeTone: kilohertz,
  tapeWow: percent,
  distortionMix: percent,
  distortionPreamp: formatDecibels,
  distortionDrive: percent,
  distortionTone: kilohertz,
  pitchShift: (semitones: number) => `${signed(semitones)} st`,
  clipperDrive: formatDecibels,
  clipperCeiling: formatDecibels,
} satisfies Record<SettingKey, (value: number) => string>;
