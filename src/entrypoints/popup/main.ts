import autoAnimate from '@formkit/auto-animate';
import {
  effectBypass,
  type Effect,
  type LimitedSettings,
  type Mix,
  type Mode,
  type SettingKey,
  type Settings,
} from '@/utils/settings';
import {
  deleteButton,
  effectChain,
  effectUnits,
  initButton,
  mixControls,
  nextPresetButton,
  optionsMenu,
  powerButton,
  preservePitchInput,
  pitchMethod,
  presetPicker,
  prevPresetButton,
  saveAsButton,
  saveButton,
  saveCancelButton,
  saveForm,
  saveNameInput,
  presetRow,
  sliders,
} from './dom';
import { createMixSync } from './mix-sync';
import { fullPresetConfig, limitedPresetConfig, PresetLibrary } from './presets';
import {
  renderBuiltinPresetOptions,
  renderMix,
  renderPlayerStatus,
  renderUserPresetOptions,
  showStatus,
} from './render';
import { initSchemes } from './scheme';
import { injectPlayerIntoActiveTab, sendCommandToPlayer } from './tab';
import './style.css';
import './schemes.css';
import { warn } from '@/utils/log';

const firstTurnedOnSettings: Record<Effect, Partial<Settings>> = {
  reverb: { reverb: 30 },
  tape: { tapeTone: 10.7, tapeWow: 30 },
  delay: { delay: 30 },
};
const tabPollIntervalMs = 900;

const fullPresets = new PresetLibrary(fullPresetConfig);
const limitedPresets = new PresetLibrary(limitedPresetConfig);
let renderedMode: Mode | undefined;
await Promise.all([fullPresets.load(), limitedPresets.load(), initSchemes()]);

const mixSync = createMixSync({
  openTab: injectPlayerIntoActiveTab,
  sendCommand: sendCommandToPlayer,
  onMixChange: adoptPresetAndRender,
  onPlayerStatus: renderPlayerStatus,
  onUnavailable(error) {
    warn('Could not reach the tab player.', error);
    powerButton.disabled = mixControls.disabled = true;
    showStatus('Cannot mix this tab. Open a media page and allow site access if asked.', 'notice');
  },
});

function adoptPresetAndRender(mix: Mix = mixSync.mix) {
  if (renderedMode !== mix.mode) {
    renderedMode = mix.mode;
    setSaveFormOpen(false);
    const library = currentLibrary();
    renderBuiltinPresetOptions(library.builtins());
    renderUserPresetOptions(library.userOptions());
  }
  renderMix(mix, mix.mode === 'full' ? fullPresets.view(mix.settings) : limitedPresets.view(mix.settings));
}

function currentLibrary() {
  return mixSync.mix.mode === 'full' ? fullPresets : limitedPresets;
}

for (const { key, input, scale } of sliders) {
  const { min, max, step, toSetting } = scale;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.addEventListener('input', () => {
    const { mix } = mixSync;
    const value = toSetting(input.valueAsNumber);
    if (mix.mode === 'full') mixSync.commit({ ...mix, settings: { ...mix.settings, [key]: value } });
    else if (key === 'speed') mixSync.commit({ ...mix, settings: { ...mix.settings, speed: value } });
  });
}

preservePitchInput.addEventListener('change', () => {
  const { mix } = mixSync;
  if (mix.mode === 'limited') {
    mixSync.commit({ ...mix, settings: { ...mix.settings, preservePitch: preservePitchInput.checked } });
  } else {
    mixSync.commit(mix, { preserve: preservePitchInput.checked });
  }
});

pitchMethod.addEventListener('change', () => {
  const { mix } = mixSync;
  const { value } = pitchMethod;
  if (mix.mode === 'full' && (value === 'independent' || value === 'speed-linked')) {
    mixSync.commit(mix, { method: value });
  }
});

const settingsBeforeTurnedOff: Partial<Record<Effect, Partial<Settings>>> = {};
for (const { effect, toggle } of effectUnits) {
  toggle.addEventListener('change', () => {
    const { mix } = mixSync;
    if (mix.mode !== 'full') return;
    const bypass: Partial<Settings> = effectBypass[effect];
    if (!toggle.checked) {
      const keys = Object.keys(bypass) as SettingKey[];
      settingsBeforeTurnedOff[effect] = Object.fromEntries(keys.map((key) => [key, mix.settings[key]]));
    }
    const effectSettings = toggle.checked ? (settingsBeforeTurnedOff[effect] ?? firstTurnedOnSettings[effect]) : bypass;
    mixSync.commit({ ...mix, settings: { ...mix.settings, ...effectSettings } });
  });
}

function moveEffect(effect: Effect, index: number) {
  const { mix } = mixSync;
  if (mix.mode !== 'full') return;
  const chain = mix.settings.chain.filter((other) => other !== effect);
  chain.splice(Math.max(0, index), 0, effect);
  if (chain.join() !== mix.settings.chain.join()) mixSync.commit({ ...mix, settings: { ...mix.settings, chain } });
}

autoAnimate(effectChain, { duration: 150 });

const dragThresholdPx = 4;
let pressedUnit: { effect: Effect; startY: number; isDragging: boolean } | undefined;
let isClickAfterDrag = false;

for (const { effect, moveHandle, header } of effectUnits) {
  moveHandle.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const { mix } = mixSync;
    if (step === undefined || mix.mode !== 'full') return;
    event.preventDefault();
    moveEffect(effect, mix.settings.chain.indexOf(effect) + step);
  });
  for (const dragZone of [moveHandle, header]) {
    dragZone.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || mixControls.disabled) return;
      pressedUnit = { effect, startY: event.clientY, isDragging: false };
    });
  }
}

function endPress() {
  pressedUnit = undefined;
  effectChain.toggleAttribute('data-dragging', false);
}

document.addEventListener('pointermove', (event) => {
  if (!pressedUnit) return;
  if (!event.buttons) {
    endPress();
    return;
  }
  if (!pressedUnit.isDragging && Math.abs(event.clientY - pressedUnit.startY) < dragThresholdPx) return;
  pressedUnit.isDragging = true;
  effectChain.toggleAttribute('data-dragging', true);
  const draggedEffect = pressedUnit.effect;
  const index = effectUnits.filter(({ effect, unit }) => {
    const { top, height } = unit.getBoundingClientRect();
    return effect !== draggedEffect && top + height / 2 < event.clientY;
  }).length;
  moveEffect(draggedEffect, index);
});
document.addEventListener('pointerup', () => {
  if (pressedUnit?.isDragging) {
    isClickAfterDrag = true;
    setTimeout(() => {
      isClickAfterDrag = false;
    });
  }
  endPress();
});
document.addEventListener('pointercancel', endPress);
document.addEventListener(
  'click',
  (event) => {
    if (!isClickAfterDrag) return;
    isClickAfterDrag = false;
    event.preventDefault();
    event.stopPropagation();
  },
  true,
);

function applyPreset(settings: Settings | LimitedSettings | undefined, enabled = true, reset = false) {
  if (!settings) return;
  if ('preservePitch' in settings) mixSync.commit({ enabled, mode: 'limited', settings });
  else {
    const preserve = reset || mixSync.method === 'speed-linked' ? { preserve: settings.pitch === 0 } : undefined;
    mixSync.commit({ enabled, mode: 'full', settings }, preserve);
  }
}

presetPicker.addEventListener('change', () => applyPreset(currentLibrary().pick(presetPicker.value)));
for (const [button, step] of [
  [prevPresetButton, -1],
  [nextPresetButton, 1],
] as const) {
  button.addEventListener('click', () => applyPreset(currentLibrary().pickNeighbor(presetPicker.value, step)));
}

async function updateStoredPresets(write: Promise<void>) {
  try {
    await write;
  } catch (error) {
    warn('Could not store presets.', error);
    showStatus('Could not save presets.', 'notice');
    return;
  }
  renderUserPresetOptions(currentLibrary().userOptions());
  adoptPresetAndRender();
}

function setSaveFormOpen(isOpen: boolean) {
  saveForm.hidden = !isOpen;
  presetRow.hidden = isOpen;
  if (isOpen) {
    saveNameInput.value = currentLibrary().editedPresetName ?? '';
    saveNameInput.select();
  }
}

function saveUserPreset(name?: string) {
  const { mix } = mixSync;
  void updateStoredPresets(
    mix.mode === 'full' ? fullPresets.save(mix.settings, name) : limitedPresets.save(mix.settings, name),
  );
}

saveButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  saveUserPreset();
});
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 's' || !(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  if (!saveButton.disabled) saveUserPreset();
});
saveAsButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  setSaveFormOpen(true);
});
initButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  applyPreset(currentLibrary().init(), mixSync.mix.enabled, true);
});
saveCancelButton.addEventListener('click', () => setSaveFormOpen(false));
saveForm.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setSaveFormOpen(false);
});
saveForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const presetName = saveNameInput.value.trim();
  if (!presetName) return;
  setSaveFormOpen(false);
  saveUserPreset(presetName);
});

deleteButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  void updateStoredPresets(currentLibrary().deleteEdited());
});

powerButton.addEventListener('click', () => {
  const { mix } = mixSync;
  mixSync.commit({ ...mix, enabled: !mix.enabled });
});
adoptPresetAndRender();

if (await mixSync.connect()) {
  powerButton.disabled = mixControls.disabled = false;
  window.setInterval(() => {
    void mixSync.sync();
  }, tabPollIntervalMs);
}
