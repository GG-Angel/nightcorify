import { eqMatches, type EqSettings } from '@/domain/eq-settings';
import { effectId, type Effect, type SettingKey, type Settings } from '@/domain/settings';
import { Equalizer } from './equalizer/Equalizer';
import { Slider } from '../ui/Slider';
import { ClipScope } from './ClipScope';

const sliderGrid =
  'grid grid-cols-[48px_minmax(0,1fr)_60px] items-center gap-x-2 border-t border-dashed border-shade px-2.5 py-0.5 text-text';

type EffectControlsProps = Readonly<{
  effect: Effect;
  settings: Settings;
  disabled: boolean;
  tabId?: number;
  sampleRate?: number;
  edit: (update: (settings: Settings) => Settings) => void;
}>;

export function EffectControls({ effect, settings, disabled, tabId, sampleRate, edit }: EffectControlsProps) {
  function updateEq(update: (eq: EqSettings) => EqSettings) {
    edit((current) => {
      const next = update(current.eq);
      return eqMatches(next, current.eq) ? current : { ...current, eq: next };
    });
  }

  function slider(setting: SettingKey, label: string, accessibleLabel: string, stacked = false) {
    return (
      <Slider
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
      return <div className={sliderGrid}>{slider('pitchShift', 'Shift', 'Pitch shift in semitones')}</div>;
    case effectId.tape:
      return (
        <div className={sliderGrid}>
          {slider('tapeTone', 'Tone', 'Tape tone')}
          {slider('tapeWow', 'Wow', 'Tape wow')}
        </div>
      );
    case effectId.distortion:
      return (
        <div className={sliderGrid}>
          {slider('distortionPreamp', 'Preamp', 'Distortion preamp')}
          {slider('distortionDrive', 'Drive', 'Distortion drive')}
          {slider('distortionTone', 'Tone', 'Distortion tone')}
          {slider('distortionMix', 'Mix', 'Distortion mix')}
        </div>
      );
    case effectId.eq:
      return <Equalizer eq={settings.eq} sampleRate={sampleRate} disabled={disabled} update={updateEq} />;
    case effectId.reverb:
      return (
        <div className={sliderGrid}>
          {slider('reverb', 'Mix', 'Reverb mix')}
          {slider('reverbDecay', 'Decay', 'Reverb decay')}
        </div>
      );
    case effectId.clipper:
      return (
        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 border-t border-dashed border-shade px-2.5 py-1.5 text-text">
          <ClipScope
            tabId={settings.clipperEnabled ? tabId : undefined}
            ceiling={settings.clipperEnabled ? settings.clipperCeiling : undefined}
          />
          <div className="grid grid-cols-[minmax(0,1fr)_56px] items-center gap-x-2 gap-y-0.5">
            {slider('clipperDrive', 'Drive', 'Hard Clipper drive', true)}
            {slider('clipperCeiling', 'Ceiling', 'Hard Clipper ceiling', true)}
          </div>
        </div>
      );
  }
}
