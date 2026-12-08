import { eqBands, flatEqGainDb } from '@/domain/equalizer-settings';
import { effectId, type Effect, type SettingKey, type Settings } from '@/domain/mix-settings';
import { formatSetting } from '@/lib/format-audio-settings';

const listSeparator = ' · ';
const summaryKeys: Record<Exclude<Effect, typeof effectId.eq>, SettingKey[]> = {
  reverb: ['reverb', 'reverbDecay'],
  tape: ['tapeTone', 'tapeWow'],
  distortion: ['distortionDrive', 'distortionMix'],
  pitch: ['pitchShift'],
  clipper: ['clipperCeiling'],
};

export function summarizeEffect(effect: Effect, settings: Settings): string {
  if (effect === effectId.eq) {
    const adjusted = eqBands.filter((band) => settings.eq[band].gain !== flatEqGainDb).length;
    if (adjusted === 0) return 'flat';
    const noun = adjusted === 1 ? 'band' : 'bands';
    return `${adjusted} ${noun} adjusted`;
  }
  return summaryKeys[effect].map((key) => formatSetting[key](settings[key])).join(listSeparator);
}
