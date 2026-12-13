import { useEffect, useState, type JSX } from 'react';
import { eqMatches, type EqSettings } from '@/domain/equalizer-settings';
import { effectType, unitLimits, type EffectUnit, type EqUnit } from '@/domain/mix-settings';
import { formatUnitSetting } from '@/lib/format-audio-settings';
import type { NumberLimits } from '@/lib/number-in-range';
import { warn } from '@/lib/log';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { ClipperScope } from './ClipperScope';
import { EffectPanel } from './EffectPanel';

const sliderPanelClass = 'grid grid-cols-slider items-center gap-x-2 gap-y-1';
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

type EqualizerLoad =
  | { status: 'loading' }
  | { status: 'ready'; component: typeof import('./equalizer/EqualizerEditor').EqualizerEditor }
  | { status: 'failed' };
type EqualizerControlsProps = Pick<EffectControlsProps, 'title' | 'sampleRate' | 'disabled' | 'editUnit'> &
  Readonly<{ unit: EqUnit }>;

function EqualizerControls({ unit, title, sampleRate, disabled, editUnit }: EqualizerControlsProps) {
  const [load, setLoad] = useState<EqualizerLoad>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    void import('./equalizer/EqualizerEditor').then(
      (editorModule) => {
        if (active) setLoad({ status: 'ready', component: editorModule.EqualizerEditor });
      },
      (error: unknown) => {
        if (!active) return;
        warn('Could not load EQ controls.', error);
        setLoad({ status: 'failed' });
      },
    );

    return () => {
      active = false;
    };
  }, []);

  if (load.status !== 'ready') {
    const failed = load.status === 'failed';
    return (
      <EffectPanel role={failed ? 'alert' : 'status'}>
        {failed ? 'Could not load EQ controls. Reopen the popup to try again.' : 'Loading EQ controls…'}
      </EffectPanel>
    );
  }

  function updateEq(update: (eq: EqSettings) => EqSettings) {
    editUnit((current) => {
      if (current.type !== effectType.eq) return current;
      const next = update(current);
      return eqMatches(next, current) ? current : { ...current, ...next };
    });
  }

  const EqualizerEditor = load.component;

  return (
    <EqualizerEditor
      idPrefix={unit.id}
      title={title}
      eq={unit}
      sampleRate={sampleRate}
      disabled={disabled}
      update={updateEq}
    />
  );
}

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
        <EffectPanel className={sliderPanelClass}>
          {slider({
            setting: 'mix',
            label: 'Mix',
            hint: 'Blend of room echo and original sound.',
            value: unit.mix,
            limits: limits.mix,
            format: format.mix,
          })}
          {slider({
            setting: 'decay',
            label: 'Decay',
            hint: 'How long the echo lasts.',
            value: unit.decay,
            limits: limits.decay,
            format: format.decay,
          })}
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
