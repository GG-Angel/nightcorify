import { useId, type JSX } from 'react';
import { TitleBar } from '@/components/AppWindow';
import { AudioSettingSlider } from '@/components/AudioSettingSlider';
import { Button } from '@/components/Button';
import { PixelIcon } from '@/components/PixelIcon';
import { SectionHeading } from '@/components/SectionHeading';
import { SettingValueOutput } from '@/components/SettingValueOutput';
import { StatusLight } from '@/components/StatusLight';
import { effectType, newUnit, speedLimits } from '@/domain/mix-settings';
import { summarizeUnit, unitTitles } from '@/features/effects/format-effect-summary';
import { formatSemitones, formatSpeed } from '@/lib/format-audio-settings';
import { semitonesPerOctave } from '@/lib/units';

const presetName = 'Late night drive';
const speed = 1.25;
const neutralSpeed = 1;
const pitchDecimalPlaces = 1;
const semitones = Number((semitonesPerOctave * Math.log2(speed)).toFixed(pitchDecimalPlaces));
const tapeUnit = newUnit(effectType.tape, []);
const [tapeTitle] = unitTitles([tapeUnit]);
const ignoreChange = () => undefined;

type PopupPreviewProps = Readonly<{ bannerUrl?: string | undefined }>;

export function PopupPreview({ bannerUrl }: PopupPreviewProps): JSX.Element {
  const speedId = useId();

  return (
    <div className="bg-desk w-89 p-2" inert aria-hidden="true">
      <div className="border-line bg-chrome shadow-raised border p-1">
        <TitleBar
          actions={
            <>
              <Button size="icon">
                <PixelIcon name="menu" />
              </Button>
              <Button size="icon" aria-pressed>
                <PixelIcon name="power" />
              </Button>
            </>
          }
        >
          <span>nightcorify.exe</span>
        </TitleBar>

        <div className="border-line bg-panel mt-1 h-20 border">
          {bannerUrl ? <img className="size-full object-cover" src={bannerUrl} alt="" /> : null}
        </div>

        <div className="mt-1 flex gap-1">
          <Button size="icon">
            <PixelIcon name="previous" />
          </Button>
          <Button className="relative block min-w-0 flex-1">
            <span className="absolute inset-y-0 right-6 left-2 flex items-center whitespace-nowrap">{presetName}</span>
            <span className="absolute inset-y-0 right-2 flex items-center">
              <PixelIcon name="dropdown" />
            </span>
          </Button>
          <Button size="icon">
            <PixelIcon name="next" />
          </Button>
        </div>

        <SectionHeading>Playback</SectionHeading>
        <div className="grid-cols-slider border-line bg-panel text-text mt-1 grid items-center gap-x-2 gap-y-1 border p-2">
          <AudioSettingSlider
            id={speedId}
            label="Speed"
            hint=""
            value={speed}
            limits={speedLimits}
            neutral={neutralSpeed}
            format={formatSpeed}
            change={ignoreChange}
          />
          <span className="col-span-2 flex items-center gap-2">
            <input className="accent-on size-3.5" type="checkbox" checked readOnly />
            <span>Change pitch</span>
          </span>
          <SettingValueOutput>{formatSemitones(semitones)}</SettingValueOutput>
        </div>

        <SectionHeading>Effects chain</SectionHeading>
        <div className="border-line bg-panel text-text relative mt-1 border">
          <span className="text-shade absolute top-0 left-0 grid h-7 w-5.5 place-items-center">
            <PixelIcon name="dragHandle" />
          </span>
          <input className="accent-on absolute top-1.75 left-5.5 size-3.5" type="checkbox" checked readOnly />
          <span className="text-shade absolute top-0 right-0 grid h-7 w-6 place-items-center">
            <PixelIcon name="close" />
          </span>
          <div className="text-title mr-6 flex h-7 items-center gap-2 pr-1 pl-11">
            {tapeTitle} <span className="text-text ml-auto">{summarizeUnit(tapeUnit)}</span>
            <PixelIcon name="expand" />
          </div>
        </div>
        <div className="mt-1">
          <Button className="outline-focus w-full justify-center outline-2 outline-offset-2 outline-dotted" icon="add">
            Add effect
          </Button>
        </div>

        <footer className="border-shade mt-1 flex items-start gap-2 border border-r-white border-b-white px-2 py-1">
          <StatusLight mode="live" />
          <span>Live.</span>
        </footer>
      </div>
    </div>
  );
}
