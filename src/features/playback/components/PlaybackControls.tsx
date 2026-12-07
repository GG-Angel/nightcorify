import { semitonesPerOctave } from '@/lib/units';
import type { LimitedSettings } from '@/domain/mix-settings';
import { mixMode, type EditMix, type Mix, type PlayerState } from '@/domain/player-state';
import { formatSetting } from '@/lib/format-audio-settings';
import { SectionHeading } from '@/components/SectionHeading';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { SettingValueOutput } from '@/components/SettingValueOutput';

const speedSetting = 'speed';
const preservePitchId = 'preserve-pitch';
const pitchDecimalPlaces = 1;

type PlaybackControlsProps = Readonly<{
  mix: Mix;
  player?: PlayerState;
  editMix: EditMix;
}>;

export function PlaybackControls({ mix, player, editMix }: PlaybackControlsProps) {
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
      <div className="mt-0.75 border border-line bg-panel px-2.5 pt-1.5 pb-2.25 text-text outline -outline-offset-3 outline-focus">
        <div className="grid grid-cols-slider items-center gap-x-2 gap-y-2">
          <AudioSettingSlider
            setting={speedSetting}
            label="Speed"
            value={speed}
            change={(_, value) => update({ speed: value })}
          />
        </div>
        <div className="grid grid-cols-slider-value items-center gap-2">
          <label className="flex items-center gap-1">
            <input
              id={preservePitchId}
              className="accent-on"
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
      </div>
    </>
  );
}
