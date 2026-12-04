import type { Effect, SettingKey, Settings } from '@/mix/settings';
import { eqBands } from '@/mix/eq';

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
  pitchShift: (semitones: number) => `${semitones > 0 ? '+' : ''}${semitones} st`,
} satisfies Record<SettingKey, (value: number) => string>;

const summaryKeys: Record<Exclude<Effect, 'eq'>, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  distortion: ['distortionDrive', 'distortionMix'],
  pitch: ['pitchShift'],
};
export function summarizeEffect(effect: Effect, settings: Settings) {
  if (effect === 'eq') {
    const adjusted = eqBands.filter((band) => settings.eq[band].gain !== 0).length;
    return adjusted === 0 ? 'flat' : `${adjusted} ${adjusted === 1 ? 'band' : 'bands'} adjusted`;
  }
  return summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(' · ');
}
