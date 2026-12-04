import type { Mix } from '@/model/state';
import { injectPlayerIntoActiveTab, readClipScope, sendCommandToPlayer } from '@/bridge/popup-client';
import { warn } from '@/lib/log';
import { bindControls, renderControls, renderResultingPitch, setControlsAvailable } from './controls';
import { bindClipScope } from './controls/clip-scope-control';
import { bindEq } from './controls/eq-control';
import { createMixSync } from './mix-sync';
import { createPresetPicker } from './presets/picker';
import { initSchemes } from './skins/schemes';
import { noticeLight, renderPlayerStatus, showStatus } from './shared/status';

const tabPollIntervalMs = 900;

export async function startPopup() {
  const mixSync = createMixSync({
    openTab: injectPlayerIntoActiveTab,
    sendCommand: sendCommandToPlayer,
    onMixChange: render,
    onPlayerStatus(state) {
      if (state.actual) renderResultingPitch(state.actual.speed, state.settings.preservePitch);
      if (state.actual?.sampleRate) eq.setSampleRate(state.actual.sampleRate);
      renderPlayerStatus(state);
    },
    onUnavailable(error) {
      warn('Could not reach the tab player.', error);
      setControlsAvailable(false);
      clipScope.render();
      showStatus('Cannot mix this tab. Open a media page and allow site access if asked.', noticeLight);
    },
  });

  const readMix = () => mixSync.mix;
  const eq = bindEq(readMix, mixSync.commit);
  const clipScope = bindClipScope(readMix, () => mixSync.tabId, readClipScope);
  const presets = createPresetPicker(readMix, mixSync.commit);

  await Promise.all([presets.load(), initSchemes()]);
  bindControls(readMix, mixSync.commit);
  presets.bind();

  function render(mix: Mix) {
    renderControls(mix);
    eq.render(mix);
    clipScope.render();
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
