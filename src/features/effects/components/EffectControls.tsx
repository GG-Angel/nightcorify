import { useEffect, useState, type JSX } from 'react';
import { eqMatches, type EqSettings } from '@/domain/equalizer-settings';
import { effectId, type Effect, type SettingKey, type Settings } from '@/domain/mix-settings';
import { warn } from '@/lib/log';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { ClipperScope } from './ClipperScope';
import { EffectPanel } from './EffectPanel';

const sliderPanelClass = 'grid grid-cols-slider items-center gap-x-2 gap-y-1';
const stackedSliderClass = 'grid grid-cols-stacked-slider items-center gap-x-2 gap-y-0.5';

type EffectControlsProps = Readonly<{
  effect: Effect;
  settings: Settings;
  disabled: boolean;
  tabId?: number | undefined;
  sampleRate?: number | undefined;
  edit: (update: (settings: Settings) => Settings) => void;
}>;

type EqualizerLoad =
  | { status: 'loading' }
  | { status: 'ready'; component: typeof import('./equalizer/EqualizerEditor').EqualizerEditor }
  | { status: 'failed' };
type EqualizerControlsProps = Pick<EffectControlsProps, 'sampleRate' | 'disabled' | 'edit'> &
  Readonly<{ eq: EqSettings }>;

function EqualizerControls({ eq, sampleRate, disabled, edit }: EqualizerControlsProps) {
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
    edit((current) => {
      const next = update(current.eq);
      return eqMatches(next, current.eq) ? current : { ...current, eq: next };
    });
  }

  const EqualizerEditor = load.component;
  return <EqualizerEditor eq={eq} sampleRate={sampleRate} disabled={disabled} update={updateEq} />;
}

export function EffectControls({
  effect,
  settings,
  disabled,
  tabId,
  sampleRate,
  edit,
}: EffectControlsProps): JSX.Element {
  function slider(setting: SettingKey, label: string, accessibleLabel: string, stacked = false) {
    return (
      <AudioSettingSlider
        setting={setting}
        label={label}
        accessibleLabel={accessibleLabel}
        value={settings[setting]}
        change={(key, value) => edit((current) => ({ ...current, [key]: value }))}
        stacked={stacked}
        disabled={stacked && !settings.clipperEnabled}
      />
    );
  }

  switch (effect) {
    case effectId.pitch:
      return (
        <EffectPanel className={sliderPanelClass}>
          {slider('pitchShift', 'Shift', 'Pitch shift in semitones')}
        </EffectPanel>
      );
    case effectId.tape:
      return (
        <EffectPanel className={sliderPanelClass}>
          {slider('tapeTone', 'Tone', 'Tape tone')}
          {slider('tapeWow', 'Wow', 'Tape wow')}
        </EffectPanel>
      );
    case effectId.distortion:
      return (
        <EffectPanel className={sliderPanelClass}>
          {slider('distortionPreamp', 'Preamp', 'Distortion preamp')}
          {slider('distortionDrive', 'Drive', 'Distortion drive')}
          {slider('distortionTone', 'Tone', 'Distortion tone')}
          {slider('distortionMix', 'Mix', 'Distortion mix')}
        </EffectPanel>
      );
    case effectId.eq:
      return <EqualizerControls eq={settings.eq} sampleRate={sampleRate} disabled={disabled} edit={edit} />;
    case effectId.reverb:
      return (
        <EffectPanel className={sliderPanelClass}>
          {slider('reverb', 'Mix', 'Reverb mix')}
          {slider('reverbDecay', 'Decay', 'Reverb decay')}
        </EffectPanel>
      );
    case effectId.clipper:
      return (
        <EffectPanel className="grid-cols-scope grid items-center gap-2">
          <ClipperScope
            tabId={settings.clipperEnabled ? tabId : undefined}
            ceiling={settings.clipperEnabled ? settings.clipperCeiling : undefined}
          />
          <div className="grid gap-3">
            <div className={stackedSliderClass}>{slider('clipperDrive', 'Drive', 'Hard Clipper drive', true)}</div>
            <div className={stackedSliderClass}>
              {slider('clipperCeiling', 'Ceiling', 'Hard Clipper ceiling', true)}
            </div>
          </div>
        </EffectPanel>
      );
  }
}
