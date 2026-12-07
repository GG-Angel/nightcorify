import { mixMode, playerPhase, type Phase, type PlayerState } from '@/domain/player-state';
import { formatSetting } from '@/lib/format-audio-settings';
import { Button } from '@/components/Button';
import { cn } from '@/lib/class-names';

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
  player?: PlayerState;
  unavailable?: boolean;
  presetError?: string;
  dismissPresetError: () => void;
}>;

export function PlayerStatus({ player, unavailable, presetError, dismissPresetError }: PlayerStatusProps) {
  const { text, light, detail } = statusMessage(player, unavailable);
  return (
    <footer className="mt-0.75 border border-shade border-r-white border-b-white px-2 py-1">
      <div className="flex items-center gap-1.75">
        <span
          id="status-light"
          className="size-3 flex-none border border-line bg-shade data-[mode=live]:bg-live data-[mode=notice]:bg-notice"
          aria-hidden="true"
          data-mode={light}
        />
        <output
          id="status"
          className={cn('flex-1', detail && 'font-bold')}
          aria-describedby={detailId}
          data-phase={player?.phase}
          data-player-mode={player?.mode}
        >
          {text}
        </output>
      </div>
      <p id={detailId} className="mt-0.5" hidden={!detail}>
        {detail}
      </p>
      {presetError ? (
        <div className="mt-0.5 flex items-center justify-between gap-1.5">
          <p role="alert">{presetError}</p>
          <Button className="px-1.5" onClick={dismissPresetError}>
            Dismiss
          </Button>
        </div>
      ) : null}
    </footer>
  );
}
