import { type EffectUnit, effectType, unitLimits } from '@nightcorify/formats/domain/mix-settings';
import type { NumberLimits } from '@nightcorify/formats/lib/number-in-range';
import type { JSX } from 'react';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { formatUnitSetting } from '@/lib/format-audio-settings';
import { ClipperScope } from './ClipperScope';
import { EffectPanel } from './EffectPanel';
import { EqualizerControls } from './equalizer/EqualizerControls';
import { RoomRings } from './RoomRings';

const sliderPanelClass = 'grid grid-cols-slider items-center gap-x-2 gap-y-1';
const reverbPanelClass = 'grid-cols-scope grid items-center gap-2';
const stackedSliderClass = 'grid grid-cols-stacked-slider items-center gap-x-2 gap-y-0.5';

export type EditUnit = (update: (unit: EffectUnit) => EffectUnit) => void;

type EffectControlsProps = Readonly<{
  unit: EffectUnit;
  title: string;
  disabled: boolean;
  tabId?: number | undefined;
  sampleRate?: number | undefined;
  editUnit: EditUnit;
}>;

type SliderOptions = Readonly<{
  setting: string;
  label: string;
  hint: string;
  value: number;
  limits: NumberLimits;
  format: (value: number) => string;
  octaves?: boolean;
  stacked?: boolean;
}>;

export function EffectControls({
  unit,
  title,
  disabled,
  tabId,
  sampleRate,
  editUnit,
}: EffectControlsProps): JSX.Element {
  function slider({ setting, label, stacked = false, ...options }: SliderOptions) {
    return (
      <AudioSettingSlider
        {...options}
        id={`${unit.id}-${setting}`}
        label={label}
        accessibleLabel={`${title} ${label.toLowerCase()}`}
        change={(value) => editUnit((current) => ({ ...current, [setting]: value }))}
        stacked={stacked}
        disabled={stacked && !unit.on}
      />
    );
  }

  function stackedSlider(options: SliderOptions) {
    return <div className={stackedSliderClass}>{slider({ ...options, stacked: true })}</div>;
  }

  switch (unit.type) {
    case effectType.tape: {
      const [limits, format] = [unitLimits.tape, formatUnitSetting.tape];
      return (
        <EffectPanel className={sliderPanelClass}>
          {slider({
            setting: 'drive',
            label: 'Drive',
            hint: 'Warm, gritty cassette sound.',
            value: unit.drive,
            limits: limits.drive,
            format: format.drive,
          })}
          {slider({
            setting: 'tone',
            label: 'Tone',
            hint: 'Lower sounds muffled, higher sounds clear.',
            value: unit.tone,
            limits: limits.tone,
            format: format.tone,
            octaves: true,
          })}
          {slider({
            setting: 'wow',
            label: 'Wow',
            hint: 'Wobbly pitch, like a worn-out tape.',
            value: unit.wow,
            limits: limits.wow,
            format: format.wow,
          })}
        </EffectPanel>
      );
    }

    case effectType.distortion: {
      const [limits, format] = [unitLimits.distortion, formatUnitSetting.distortion];
      return (
        <EffectPanel className={sliderPanelClass}>
          {slider({
            setting: 'preamp',
            label: 'Preamp',
            hint: 'Louder input for stronger distortion.',
            value: unit.preamp,
            limits: limits.preamp,
            format: format.preamp,
          })}
          {slider({
            setting: 'drive',
            label: 'Drive',
            hint: 'How fuzzy and crunchy it gets.',
            value: unit.drive,
            limits: limits.drive,
            format: format.drive,
          })}
          {slider({
            setting: 'tone',
            label: 'Tone',
            hint: 'Lower sounds smoother, higher sounds harsher.',
            value: unit.tone,
            limits: limits.tone,
            format: format.tone,
            octaves: true,
          })}
          {slider({
            setting: 'mix',
            label: 'Mix',
            hint: 'Blend of distorted and original sound.',
            value: unit.mix,
            limits: limits.mix,
            format: format.mix,
          })}
        </EffectPanel>
      );
    }

    case effectType.eq:
      return (
        <EqualizerControls unit={unit} title={title} sampleRate={sampleRate} disabled={disabled} editUnit={editUnit} />
      );

    case effectType.reverb: {
      const [limits, format] = [unitLimits.reverb, formatUnitSetting.reverb];
      return (
        <EffectPanel className={reverbPanelClass}>
          <RoomRings unitId={unit.id} mix={unit.on ? unit.mix : 0} decay={unit.decay} />
          <div className="grid gap-3">
            {stackedSlider({
              setting: 'mix',
              label: 'Mix',
              hint: 'Blend of room echo and original sound.',
              value: unit.mix,
              limits: limits.mix,
              format: format.mix,
            })}
            {stackedSlider({
              setting: 'decay',
              label: 'Decay',
              hint: 'How long the echo lasts.',
              value: unit.decay,
              limits: limits.decay,
              format: format.decay,
            })}
          </div>
        </EffectPanel>
      );
    }

    case effectType.clipper: {
      const [limits, format] = [unitLimits.clipper, formatUnitSetting.clipper];
      return (
        <EffectPanel className="grid-cols-scope grid items-center gap-2">
          <ClipperScope
            unitId={unit.id}
            tabId={unit.on ? tabId : undefined}
            ceiling={unit.on ? unit.ceiling : undefined}
          />
          <div className="grid gap-3">
            <div className={stackedSliderClass}>
              {slider({
                setting: 'drive',
                label: 'Drive',
                hint: 'Makes it louder. Too much sounds crunchy.',
                value: unit.drive,
                limits: limits.drive,
                format: format.drive,
                stacked: true,
              })}
            </div>
            <div className={stackedSliderClass}>
              {slider({
                setting: 'ceiling',
                label: 'Ceiling',
                hint: 'Maximum volume. Anything louder is cut off.',
                value: unit.ceiling,
                limits: limits.ceiling,
                format: format.ceiling,
                stacked: true,
              })}
            </div>
          </div>
        </EffectPanel>
      );
    }
  }
}
