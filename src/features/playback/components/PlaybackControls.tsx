import { semitonesPerOctave } from '@/lib/units';
import type { LimitedSettings } from '@/domain/mix-settings';
import { mixMode, type EditMix, type Mix, type PlayerState } from '@/domain/player-state';
import { formatSetting } from '@/lib/format-audio-settings';
import { SectionHeading } from '@/components/SectionHeading';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { SettingValueOutput } from '@/components/SettingValueOutput';
import type { JSX } from 'react';

const speedSetting = 'speed';
const preservePitchId = 'preserve-pitch';
const pitchDecimalPlaces = 1;

type PlaybackControlsProps = Readonly<{
  mix: Mix;
  player?: PlayerState | undefined;
  editMix: EditMix;
}>;

export function PlaybackControls({ mix, player, editMix }: PlaybackControlsProps): JSX.Element {
  const { speed, preservePitch } = mix.settings;
  const useActual = mix === player && player.actual;
  const effectiveSpeed = useActual ? useActual.speed : speed;
  const semitones =
    preservePitch || effectiveSpeed <= 0
      ? 0
      : Number((semitonesPerOctave * Math.log2(effectiveSpeed)).toFixed(pitchDecimalPlaces));

  function update(settings: Partial<LimitedSettings>) {
    editMix((current) => {
      if (current.mode === mixMode.full) return { ...current, settings: { ...current.settings, ...settings } };
      return { ...current, settings: { ...current.settings, ...settings } };
    });
  }

  return (
    <>
      <SectionHeading>Playback</SectionHeading>
      <div className="grid-cols-slider border-line bg-panel text-text mt-1 grid items-center gap-x-2 gap-y-1 border p-2">
        <AudioSettingSlider
          setting={speedSetting}
          label="Speed"
          value={speed}
          change={(_, value) => update({ speed: value })}
        />
        <label className="col-span-2 flex items-center gap-2">
          <input
            id={preservePitchId}
            className="accent-on size-3.5"
            type="checkbox"
            checked={preservePitch}
            onChange={({ currentTarget: { checked } }) => update({ preservePitch: checked })}
          />
          <span>Preserve pitch</span>
        </label>
        <SettingValueOutput
          id="resulting-pitch"
          htmlFor={`${speedSetting} ${preservePitchId}`}
          aria-label="Resulting pitch"
          title="Playback pitch change before effects"
        >
          {formatSetting.pitchShift(semitones)}
        </SettingValueOutput>
      </div>
    </>
  );
}
