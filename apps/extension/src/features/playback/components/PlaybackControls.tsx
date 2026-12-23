import { type LimitedSettings, speedLimits } from '@nightcorify/formats/domain/mix-settings';
import { type EditMix, type Mix, mixMode, type PlayerState } from '@nightcorify/formats/domain/player-state';
import { semitonesPerOctave } from '@nightcorify/formats/lib/units';
import { SectionHeading } from '@nightcorify/ui/components/SectionHeading';
import type { JSX } from 'react';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { SettingValueOutput } from '@/components/SettingValueOutput';
import { formatSemitones, formatSpeed } from '@/lib/format-audio-settings';

const speedId = 'speed';
const changePitchId = 'change-pitch';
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
      if (current.mode === mixMode.full) {
        return { ...current, settings: { ...current.settings, ...settings } };
      }

      return { ...current, settings: { ...current.settings, ...settings } };
    });
  }

  return (
    <>
      <SectionHeading>Playback</SectionHeading>
      <div className="grid-cols-slider border-line bg-panel text-text mt-1 grid items-center gap-x-2 gap-y-1 border p-2">
        <AudioSettingSlider
          id={speedId}
          label="Speed"
          hint="How fast the audio plays."
          value={speed}
          limits={speedLimits}
          neutral={1}
          format={formatSpeed}
          change={(value) => update({ speed: value })}
        />
        <label className="col-span-2 flex items-center gap-2" title="Faster also sounds higher, like a chipmunk.">
          <input
            id={changePitchId}
            className="accent-on size-3.5"
            type="checkbox"
            checked={!preservePitch}
            onChange={({ currentTarget: { checked } }) => update({ preservePitch: !checked })}
          />
          <span>Change pitch</span>
        </label>
        <SettingValueOutput
          id="resulting-pitch"
          htmlFor={`${speedId} ${changePitchId}`}
          aria-label="Resulting pitch"
          title="Playback pitch change before effects"
        >
          {formatSemitones(semitones)}
        </SettingValueOutput>
      </div>
    </>
  );
}
