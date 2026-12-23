import { eqBands, flatEqGainDb } from '@nightcorify/formats/domain/equalizer-settings';
import { type EffectType, type EffectUnit, effectType } from '@nightcorify/formats/domain/mix-settings';
import { formatUnitSetting } from '@/lib/format-audio-settings';

const listSeparator = ' · ';

export const effectTitle: Record<EffectType, string> = {
  tape: 'Tape',
  distortion: 'Distortion',
  eq: 'EQ',
  reverb: 'Reverb',
  clipper: 'Hard Clipper',
};

export function unitTitles(chain: readonly EffectUnit[]): string[] {
  const counts = new Map<EffectType, number>();
  return chain.map(({ type }) => {
    const count = (counts.get(type) ?? 0) + 1;
    counts.set(type, count);
    return count === 1 ? effectTitle[type] : `${effectTitle[type]} ${count}`;
  });
}

export function summarizeUnit(unit: EffectUnit): string {
  switch (unit.type) {
    case effectType.eq: {
      const adjusted = eqBands.filter((band) => unit[band].gain !== flatEqGainDb).length;
      if (adjusted === 0) {
        return 'flat';
      }

      return `${adjusted} ${adjusted === 1 ? 'band' : 'bands'} adjusted`;
    }
    case effectType.tape:
      return [
        formatUnitSetting.tape.drive(unit.drive),
        formatUnitSetting.tape.tone(unit.tone),
        formatUnitSetting.tape.wow(unit.wow),
      ].join(listSeparator);
    case effectType.distortion:
      return [formatUnitSetting.distortion.drive(unit.drive), formatUnitSetting.distortion.mix(unit.mix)].join(
        listSeparator,
      );
    case effectType.reverb:
      return [formatUnitSetting.reverb.mix(unit.mix), formatUnitSetting.reverb.decay(unit.decay)].join(listSeparator);
    case effectType.clipper:
      return formatUnitSetting.clipper.ceiling(unit.ceiling);
  }
}
