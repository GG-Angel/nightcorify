import { mixMode, playerPhase, type Phase, type PlayerState } from '@/model/state';
import { formatSetting } from '../controls/format';
import { getPopupElement } from './get-popup-element';

export const noticeLight = 'notice';

const statusOutput = getPopupElement('status', HTMLOutputElement);
const statusLight = getPopupElement('status-light', HTMLSpanElement);
const statusDetail = getPopupElement('status-detail', HTMLParagraphElement);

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

function describePlayerState({ phase, actual, settings }: PlayerState) {
  const text = statusTextByPhase[phase];
  if (actual && phase === playerPhase.live && actual.speed !== settings.speed)
    return `${text} Player set to ${formatSetting.speed(actual.speed)}.`;
  if (actual && phase === playerPhase.audioError) return `${text} ${formatSetting.speed(actual.speed)}.`;
  return text;
}

export function showStatus(
  text: string,
  lightMode: typeof playerPhase.off | typeof playerPhase.live | typeof noticeLight,
  detail = '',
) {
  if (statusOutput.value !== text) statusOutput.value = text;
  statusOutput.classList.toggle('font-bold', !!detail);
  if (statusDetail.textContent !== detail) statusDetail.textContent = detail;
  statusDetail.hidden = !detail;
  statusLight.dataset.mode = lightMode;
}

export function renderPlayerStatus(state: PlayerState) {
  statusOutput.dataset.phase = state.phase;
  statusOutput.dataset.playerMode = state.mode;
  if (state.mode === mixMode.limited) {
    showStatus('Limited controls', noticeLight, 'Audio effects are not available for this site.');
    return;
  }
  const { phase } = state;
  showStatus(describePlayerState(state), phase === playerPhase.off || phase === playerPhase.live ? phase : noticeLight);
}
