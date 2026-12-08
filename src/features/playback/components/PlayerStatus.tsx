import { mixMode, playerPhase, type Phase, type PlayerState } from '@/domain/player-state';
import { formatSetting } from '@/lib/format-audio-settings';
import { Button } from '@/components/Button';
import { StatusLight } from '@/components/StatusLight';
import type { JSX } from 'react';

const detailId = 'status-detail';
const noticeLight = 'notice';
const statusTextByPhase: Record<Phase, string> = {
  [playerPhase.off]: 'Disabled. Pick a preset or press power.',
  [playerPhase.waiting]: 'Ready. Start audio or video.',
  [playerPhase.live]: 'Live.',
  [playerPhase.gesture]: 'Click the page to unlock audio effects.',
  [playerPhase.audioError]: 'Audio effects unavailable for this player.',
  [playerPhase.pitchLoading]: 'Loading pitch shift.',
  [playerPhase.pitchError]: 'Pitch shift unavailable. Other effects are still active.',
  [playerPhase.eqError]: 'EQ unavailable. Other effects are still active.',
};

function statusMessage(player?: PlayerState, unavailable?: boolean) {
  if (unavailable)
    return { text: 'Cannot mix this tab. Open a media page and allow site access if asked.', light: noticeLight };
  if (!player) return { text: 'Connecting to this tab…' };
  const { phase, actual, settings, mode } = player;
  if (mode === mixMode.limited)
    return { text: 'Limited controls', light: noticeLight, detail: 'Audio effects are not available for this site.' };

  let text = statusTextByPhase[phase];
  if (actual && phase === playerPhase.live && actual.speed !== settings.speed)
    text += ` Player set to ${formatSetting.speed(actual.speed)}.`;
  if (actual && phase === playerPhase.audioError) text += ` ${formatSetting.speed(actual.speed)}.`;
  return { text, light: phase === playerPhase.off || phase === playerPhase.live ? phase : noticeLight };
}

type PlayerStatusProps = Readonly<{
  player?: PlayerState | undefined;
  unavailable?: boolean | undefined;
  presetError?: string | undefined;
  dismissPresetError: () => void;
}>;

export function PlayerStatus({ player, unavailable, presetError, dismissPresetError }: PlayerStatusProps): JSX.Element {
  const { text, light, detail } = statusMessage(player, unavailable);
  return (
    <footer className="border-shade mt-1 flex items-start gap-2 border border-r-white border-b-white px-2 py-1">
      <StatusLight id="status-light" mode={light} />
      <div className="min-w-0 flex-1">
        <output
          id="status"
          className="block"
          aria-describedby={detailId}
          data-phase={player?.phase}
          data-player-mode={player?.mode}
        >
          {text}
        </output>
        <p id={detailId} hidden={!detail}>
          {detail}
        </p>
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
