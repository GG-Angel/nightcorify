import { effectType, newUnit } from '@nightcorify/formats/domain/mix-settings';
import { type FullMix, mixMode, playerPhase } from '@nightcorify/formats/domain/player-state';
import { Button } from '@nightcorify/ui/components/Button';
import { PixelIcon } from '@nightcorify/ui/components/PixelIcon';
import { TitleBar } from '@nightcorify/ui/components/TitleBar';
import type { JSX } from 'react';
import { EffectRack } from '@/features/effects/components/EffectRack';
import { PlaybackControls } from '@/features/playback/components/PlaybackControls';
import { PlayerPowerButton } from '@/features/playback/components/PlayerPowerButton';
import { PlayerStatus } from '@/features/playback/components/PlayerStatus';
import { SkinBanner } from './SkinBanner';

const presetName = 'Late night drive';
const previewMix: FullMix = {
  mode: mixMode.full,
  enabled: true,
  settings: { speed: 1.25, preservePitch: false, chain: [newUnit(effectType.tape, [])] },
};
const ignoreChange = () => undefined;

type PopupPreviewProps = Readonly<{ bannerUrl?: string | undefined; bannerPosition?: number | undefined }>;

export function PopupPreview({ bannerUrl, bannerPosition }: PopupPreviewProps): JSX.Element {
  return (
    <div className="bg-desk w-89 p-2" inert aria-hidden="true">
      <div className="border-line bg-chrome shadow-raised border p-1">
        <TitleBar
          actions={
            <>
              <Button size="icon">
                <PixelIcon name="menu" />
              </Button>
              <PlayerPowerButton limited={false} enabled disabled={false} toggle={ignoreChange} />
            </>
          }
        >
          <span>nightcorify.exe</span>
        </TitleBar>

        <SkinBanner url={bannerUrl} position={bannerPosition} />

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

        <PlaybackControls mix={previewMix} editMix={ignoreChange} />
        <EffectRack settings={previewMix.settings} hidden={false} disabled={false} editMix={ignoreChange} />
        <PlayerStatus player={{ ...previewMix, phase: playerPhase.live }} dismissPresetError={ignoreChange} />
      </div>
    </div>
  );
}
