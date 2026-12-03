import type { Mix } from '@/mix/state';
import { injectPlayerIntoActiveTab, sendCommandToPlayer } from '@/tab-player/client';
import { warn } from '@/utils/log';
import { bindControls, renderControls, renderResultingPitch, setControlsAvailable } from './controls/controls';
import { createMixSync } from './mix-sync';
import { createPresetPicker } from './presets/picker';
import { initSchemes } from './skins/scheme';
import { renderPlayerStatus, showStatus } from './status';

const tabPollIntervalMs = 900;

export async function startPopup() {
  const mixSync = createMixSync({
    openTab: injectPlayerIntoActiveTab,
    sendCommand: sendCommandToPlayer,
    onMixChange: render,
    onPlayerStatus(state) {
      if (state.actual) renderResultingPitch(state.actual.speed, state.settings.preservePitch);
      renderPlayerStatus(state);
    },
    onUnavailable(error) {
      warn('Could not reach the tab player.', error);
      setControlsAvailable(false);
      showStatus('Cannot mix this tab. Open a media page and allow site access if asked.', 'notice');
    },
  });
  const readMix = () => mixSync.mix;
  const presets = createPresetPicker(readMix, mixSync.commit);
  await Promise.all([presets.load(), initSchemes()]);
  bindControls(readMix, mixSync.commit);
  presets.bind();

  function render(mix: Mix) {
    renderControls(mix);
    presets.render(mix);
  }

  render(readMix());
  if (await mixSync.connect()) {
    setControlsAvailable(true);
    window.setInterval(() => {
      void mixSync.sync();
    }, tabPollIntervalMs);
  }
}
