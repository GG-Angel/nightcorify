import type { Effect, SettingKey, Settings } from '@/mix/settings';
import { eqBands } from '@/mix/eq';

const percent = (value: number) => `${value}%`;
const kilohertz = (value: number) => `${value.toFixed(1)} kHz`;
const decibels = (db: number) => `${db > 0 ? '+' : ''}${db} dB`;

export const formatSetting = {
  speed: (speed: number) => `${speed.toFixed(2)}x`,
  reverb: percent,
  reverbDecay: (decay: number) => `${decay.toFixed(1)} s`,
  tapeTone: kilohertz,
  tapeWow: percent,
  distortionMix: percent,
  distortionPreamp: decibels,
  distortionDrive: percent,
  distortionTone: kilohertz,
  pitchShift: (semitones: number) => `${semitones > 0 ? '+' : ''}${semitones} st`,
  clipperDrive: decibels,
  clipperCeiling: decibels,
} satisfies Record<SettingKey, (value: number) => string>;

const summaryKeys: Record<Exclude<Effect, 'eq'>, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  distortion: ['distortionDrive', 'distortionMix'],
  pitch: ['pitchShift'],
  clipper: ['clipperCeiling'],
};
export function summarizeEffect(effect: Effect, settings: Settings) {
  if (effect === 'eq') {
    const adjusted = eqBands.filter((band) => settings.eq[band].gain !== 0).length;
    if (adjusted === 0) return 'flat';
    const noun = adjusted === 1 ? 'band' : 'bands';
    return `${adjusted} ${noun} adjusted`;
  }
  return summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(' · ');
}
