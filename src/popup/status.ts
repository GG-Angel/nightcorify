import type { Phase, PlayerState } from '@/mix/state';
import { formatSetting } from './controls/format';
import { getPopupElement } from './element';

const statusOutput = getPopupElement('status', HTMLOutputElement);
const statusLight = getPopupElement('status-light', HTMLSpanElement);
const statusDetail = getPopupElement('status-detail', HTMLParagraphElement);

const statusTextByPhase: Record<Phase, string> = {
  off: 'Disabled. Pick a preset or press power.',
  waiting: 'Ready. Start audio or video.',
  live: 'Live.',
  gesture: 'Click the page to unlock audio effects.',
  'audio-error': 'Audio effects unavailable for this player.',
  'pitch-loading': 'Loading pitch shift.',
  'pitch-error': 'Pitch shift unavailable. Other effects are still active.',
  'eq-error': 'EQ unavailable. Other effects are still active.',
};

function describePlayerState({ phase, actual, settings }: PlayerState) {
  if (actual && phase === 'live' && actual.speed !== settings.speed)
    return `Live. Player set to ${formatSetting.speed(actual.speed)}.`;
  if (actual && phase === 'audio-error') return `${statusTextByPhase[phase]} ${formatSetting.speed(actual.speed)}.`;
  return statusTextByPhase[phase];
}

export function showStatus(text: string, lightMode: 'off' | 'live' | 'notice', detail = '') {
  if (statusOutput.value !== text) statusOutput.value = text;
  statusOutput.classList.toggle('font-bold', !!detail);
  if (statusDetail.textContent !== detail) statusDetail.textContent = detail;
  statusDetail.hidden = !detail;
  statusLight.dataset.mode = lightMode;
}

export function renderPlayerStatus(state: PlayerState) {
  if (state.mode === 'limited') {
    showStatus('Limited controls', 'notice', 'Audio effects are not available for this site.');
    return;
  }
  showStatus(describePlayerState(state), state.phase === 'off' || state.phase === 'live' ? state.phase : 'notice');
}
