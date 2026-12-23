import type { UnitLimits } from '@nightcorify/formats/domain/mix-settings';

const percent = (value: number): string => `${value}%`;
const tenths = (value: number): string => value.toFixed(1);
const kilohertz = (value: number): string => `${tenths(value)} kHz`;
const seconds = (value: number): string => `${tenths(value)} s`;
const signed = (value: number): string => `${value > 0 ? '+' : ''}${value}`;
const speedDecimalPlaces = 2;

export const formatDecibels = (db: number): string => `${signed(db)} dB`;
export const formatSemitones = (semitones: number): string => `${signed(semitones)} st`;
export const formatSpeed = (speed: number): string => `${speed.toFixed(speedDecimalPlaces)}x`;

export const formatUnitSetting: {
  [T in keyof UnitLimits]: Record<keyof UnitLimits[T], (value: number) => string>;
} = {
  tape: { drive: percent, tone: kilohertz, wow: percent },
  distortion: { preamp: formatDecibels, drive: percent, tone: kilohertz, mix: percent },
  reverb: { mix: percent, decay: seconds },
  clipper: { drive: formatDecibels, ceiling: formatDecibels },
};
