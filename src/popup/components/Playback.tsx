import { semitonesPerOctave } from '@/lib/units';
import type { LimitedSettings } from '@/model/settings';
import { mixMode, type Mix, type PlayerState } from '@/model/state';
import type { EditMix } from '../hooks/use-player';
import { formatSetting } from '../lib/format';
import { outputClass, Slider } from './Slider';

type PlaybackProps = Readonly<{
  mix: Mix;
  player?: PlayerState;
  editMix: EditMix;
}>;

export function Playback({ mix, player, editMix }: PlaybackProps) {
  const { speed, preservePitch } = mix.settings;
  const useActual = mix === player && player.actual;
  const effectiveSpeed = useActual ? useActual.speed : speed;
  const semitones =
    preservePitch || effectiveSpeed <= 0 ? 0 : Number((semitonesPerOctave * Math.log2(effectiveSpeed)).toFixed(1));
  function update(settings: Partial<LimitedSettings>) {
    editMix((current) => {
      if (current.mode === mixMode.full) return { ...current, settings: { ...current.settings, ...settings } };
      return { ...current, settings: { ...current.settings, ...settings } };
    });
  }
  return (
    <>
      <h2 className="mt-1.5 mb-0.75 border-b border-line px-0.5 pb-0.5">Playback</h2>
      <div className="mt-0.75 border border-line bg-panel px-2.5 pt-1.5 pb-2.25 text-text outline -outline-offset-3 outline-focus">
        <div className="grid grid-cols-[48px_minmax(0,1fr)_60px] items-center gap-2">
          <Slider setting="speed" label="Speed" value={speed} change={(_, value) => update({ speed: value })} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_60px] items-center gap-2">
          <label className="flex items-center gap-1">
            <input
              id="preserve-pitch"
              className="accent-on"
              type="checkbox"
              checked={preservePitch}
              onChange={({ currentTarget: { checked } }) => update({ preservePitch: checked })}
            />
            <span>Preserve pitch</span>
          </label>
          <output
            id="resulting-pitch"
            htmlFor="speed preserve-pitch"
            aria-label="Resulting pitch"
            title="Playback pitch change before effects"
            aria-live="off"
            className={outputClass}
          >
            {formatSetting.pitchShift(semitones)}
          </output>
        </div>
      </div>
    </>
  );
}
