import { eqBands, flatEqGainDb } from '@/domain/eq-settings';
import { effectId, type Effect, type SettingKey, type Settings } from '@/domain/settings';
import { listSeparator } from '@/ui/glyphs';

const percent = (value: number) => `${value}%`;
const tenths = (value: number) => value.toFixed(1);
const kilohertz = (value: number) => `${tenths(value)} kHz`;
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`;
const speedDecimalPlaces = 2;
const svgCoordinateDecimalPlaces = 2;

export const formatDecibels = (db: number) => `${signed(db)} dB`;
export const formatSvgCoordinate = (coordinate: number) => coordinate.toFixed(svgCoordinateDecimalPlaces);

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

const summaryKeys: Record<Exclude<Effect, typeof effectId.eq>, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  distortion: ['distortionDrive', 'distortionMix'],
  pitch: ['pitchShift'],
  clipper: ['clipperCeiling'],
};

export function summarizeEffect(effect: Effect, settings: Settings) {
  if (effect === effectId.eq) {
    const adjusted = eqBands.filter((band) => settings.eq[band].gain !== flatEqGainDb).length;
    if (adjusted === 0) return 'flat';
    const noun = adjusted === 1 ? 'band' : 'bands';
    return `${adjusted} ${noun} adjusted`;
  }
  return summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(listSeparator);
}
