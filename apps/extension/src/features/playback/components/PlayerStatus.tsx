import { mixMode, type Phase, type PlayerState, playerPhase } from '@nightcorify/formats/domain/player-state';
import { Button } from '@nightcorify/ui/components/Button';
import { StatusLight } from '@nightcorify/ui/components/StatusLight';
import type { JSX } from 'react';
import { formatSpeed } from '@/lib/format-audio-settings';

const noticeLight = 'notice';
const noEffectsText = 'Effects aren’t available on this page';
const statusTextByPhase: Record<Phase, string> = {
  [playerPhase.off]: 'Off. Pick a preset to start.',
  [playerPhase.waiting]: 'Ready. Play something.',
  [playerPhase.live]: 'Live.',
  [playerPhase.gesture]: 'Click the page to turn on effects.',
  [playerPhase.audioError]: `${noEffectsText}.`,
  [playerPhase.eqError]: 'EQ unavailable. Other effects are still active.',
};

function statusMessage(player?: PlayerState, unavailable?: boolean) {
  if (unavailable) {
    return { text: 'Effects don’t work on this page.', light: noticeLight };
  }

  if (!player) {
    return { text: 'Connecting…' };
  }

  const { phase, actual, settings, mode } = player;
  if (mode === mixMode.limited) {
    return { text: 'Effects aren’t available on this site.', light: noticeLight };
  }

  let text = statusTextByPhase[phase];
  if (actual && phase === playerPhase.live && actual.speed !== settings.speed) {
    text += ` Player set to ${formatSpeed(actual.speed)}.`;
  }

  if (actual && phase === playerPhase.audioError) {
    text = `${noEffectsText} (${formatSpeed(actual.speed)}).`;
  }

  return { text, light: phase === playerPhase.off || phase === playerPhase.live ? phase : noticeLight };
}

type PlayerStatusProps = Readonly<{
  player?: PlayerState | undefined;
  unavailable?: boolean | undefined;
  presetError?: string | undefined;
  dismissPresetError: () => void;
}>;

export function PlayerStatus({ player, unavailable, presetError, dismissPresetError }: PlayerStatusProps): JSX.Element {
  const { text, light } = statusMessage(player, unavailable);
  return (
    <footer className="border-shade mt-1 flex items-start gap-2 border border-r-white border-b-white px-2 py-1">
      <StatusLight id="status-light" mode={light} />
      <div className="min-w-0 flex-1">
        <output id="status" className="block" data-phase={player?.phase} data-player-mode={player?.mode}>
          {text}
        </output>
        {presetError ? (
          <div className="mt-1 flex items-center justify-between gap-2">
            <p role="alert">{presetError}</p>
            <Button onClick={dismissPresetError}>Dismiss</Button>
          </div>
        ) : null}
      </div>
    </footer>
  );
}
