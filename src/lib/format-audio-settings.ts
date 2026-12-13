import type { SettingKey } from '@/domain/mix-settings';

const percent = (value: number): string => `${value}%`;
const tenths = (value: number): string => value.toFixed(1);
const kilohertz = (value: number): string => `${tenths(value)} kHz`;
const signed = (value: number): string => `${value > 0 ? '+' : ''}${value}`;
const speedDecimalPlaces = 2;

export const formatDecibels = (db: number): string => `${signed(db)} dB`;
export const formatSemitones = (semitones: number): string => `${signed(semitones)} st`;

export const formatSetting: Record<SettingKey, (value: number) => string> = {
  speed: (speed: number): string => `${speed.toFixed(speedDecimalPlaces)}x`,
  reverb: percent,
  reverbDecay: (decay: number): string => `${tenths(decay)} s`,
  tapeTone: kilohertz,
  tapeWow: percent,
  distortionMix: percent,
  distortionPreamp: formatDecibels,
  distortionDrive: percent,
  distortionTone: kilohertz,
  clipperDrive: formatDecibels,
  clipperCeiling: formatDecibels,
};
