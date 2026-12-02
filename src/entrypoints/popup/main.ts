import autoAnimate from '@formkit/auto-animate';
import {
  defaultMix,
  effectBypass,
  initSettings,
  type Command,
  type Effect,
  type Mix,
  type SettingKey,
  type Settings,
} from '../../settings';
import {
  deleteButton,
  effectChain,
  effectUnits,
  initButton,
  mixControls,
  nextPresetButton,
  optionsMenu,
  powerButton,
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
import {
  adoptMatchingUserPreset,
  isUserOptionValue,
  loadUserPresets,
  neighborPresetOptionValue,
  persistUserPresets,
  presetLibrary,
  presetOptions,
  userPresetNameOf,
} from './presets';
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
import { warn } from '../../log';

const firstTurnedOnSettings: Record<Effect, Partial<Settings>> = {
  reverb: { reverb: 30 },
  tape: { tapeTone: 10.7, tapeWow: 30 },
  delay: { delay: 30 },
};
const tabPollIntervalMs = 900;

renderBuiltinPresetOptions();
await Promise.all([loadUserPresets(), initSchemes()]);

let mix: Mix = defaultMix;
let tabId: number | undefined;
let hasUnsentChanges = false;
let isRequestInFlight = false;

function adoptPresetAndRender() {
  adoptMatchingUserPreset(mix.settings);
  renderMix(mix);
}

function markTabUnreachable(error: unknown) {
  warn('Could not reach the tab player.', error);
  tabId = undefined;
  powerButton.disabled = mixControls.disabled = true;
  showStatus('Cannot mix this tab. Open a media page and allow site access if asked.', 'notice');
}

async function syncWithTab() {
  if (tabId === undefined || isRequestInFlight) return;
  const command: Command = hasUnsentChanges ? { type: 'nightcorify:set', ...mix } : { type: 'nightcorify:get' };
  isRequestInFlight = true;
  hasUnsentChanges = false;
  try {
    const tabState = await sendCommandToPlayer(tabId, command);
    if (!hasUnsentChanges) {
      mix = tabState;
      adoptPresetAndRender();
      renderPlayerStatus(tabState);
    }
  } catch (error) {
    markTabUnreachable(error);
  } finally {
    isRequestInFlight = false;
    if (hasUnsentChanges) void syncWithTab();
  }
}

function commitMix(nextMix: Mix) {
  mix = nextMix;
  adoptPresetAndRender();
  hasUnsentChanges = true;
  void syncWithTab();
}

for (const { key, input, scale } of sliders) {
  const { min, max, step, toSetting } = scale;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.addEventListener('input', () => {
    commitMix({ ...mix, settings: { ...mix.settings, [key]: toSetting(input.valueAsNumber) } });
  });
}

const settingsBeforeTurnedOff: Partial<Record<Effect, Partial<Settings>>> = {};
for (const { effect, toggle } of effectUnits) {
  toggle.addEventListener('change', () => {
    const bypass: Partial<Settings> = effectBypass[effect];
    if (!toggle.checked) {
      const keys = Object.keys(bypass) as SettingKey[];
      settingsBeforeTurnedOff[effect] = Object.fromEntries(keys.map((key) => [key, mix.settings[key]]));
    }
    const effectSettings = toggle.checked ? (settingsBeforeTurnedOff[effect] ?? firstTurnedOnSettings[effect]) : bypass;
    commitMix({ ...mix, settings: { ...mix.settings, ...effectSettings } });
  });
}

function moveEffect(effect: Effect, index: number) {
  const chain = mix.settings.chain.filter((other) => other !== effect);
  chain.splice(Math.max(0, index), 0, effect);
  if (chain.join() !== mix.settings.chain.join()) commitMix({ ...mix, settings: { ...mix.settings, chain } });
}

autoAnimate(effectChain, { duration: 150 });

const dragThresholdPx = 4;
let pressedUnit: { effect: Effect; startY: number; isDragging: boolean } | undefined;
let isClickAfterDrag = false;

for (const { effect, moveHandle, header } of effectUnits) {
  moveHandle.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (step === undefined) return;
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

function pickPreset(optionValue: string) {
  const option = presetOptions().find((candidate) => candidate.value === optionValue);
  if (!option) return;
  presetLibrary.editedPresetName = isUserOptionValue(optionValue) ? userPresetNameOf(optionValue) : undefined;
  commitMix({ enabled: true, settings: { ...option.settings } });
}

presetPicker.addEventListener('change', () => pickPreset(presetPicker.value));
for (const [button, step] of [
  [prevPresetButton, -1],
  [nextPresetButton, 1],
] as const) {
  button.addEventListener('click', () => pickPreset(neighborPresetOptionValue(presetPicker.value, step)));
}

async function storeUserPresets(nextUserPresets: Record<string, Settings>) {
  presetLibrary.userPresets = nextUserPresets;
  renderUserPresetOptions();
  adoptPresetAndRender();
  try {
    await persistUserPresets();
  } catch (error) {
    warn('Could not store presets.', error);
    showStatus('Could not save presets.', 'notice');
  }
}

function setSaveFormOpen(isOpen: boolean) {
  saveForm.hidden = !isOpen;
  presetRow.hidden = isOpen;
  if (isOpen) {
    saveNameInput.value = presetLibrary.editedPresetName ?? '';
    saveNameInput.select();
  }
}

const saveUserPreset = (name: string) =>
  void storeUserPresets({ ...presetLibrary.userPresets, [name]: { ...mix.settings } });

function saveEditedPreset() {
  if (presetLibrary.editedPresetName !== undefined) saveUserPreset(presetLibrary.editedPresetName);
}

saveButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  saveEditedPreset();
});
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 's' || !(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  if (!saveButton.disabled) saveEditedPreset();
});
saveAsButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  setSaveFormOpen(true);
});
initButton.addEventListener('click', () => {
  optionsMenu.hidePopover();
  presetLibrary.editedPresetName = undefined;
  commitMix({ ...mix, settings: { ...initSettings } });
});
saveCancelButton.addEventListener('click', () => setSaveFormOpen(false));
saveForm.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setSaveFormOpen(false);
});
saveForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const presetName = saveNameInput.value.trim();
  if (!presetName) return;
  presetLibrary.editedPresetName = presetName;
  setSaveFormOpen(false);
  saveUserPreset(presetName);
});

deleteButton.addEventListener('click', () => {
  if (presetLibrary.editedPresetName === undefined) return;
  const { [presetLibrary.editedPresetName]: _deleted, ...remainingUserPresets } = presetLibrary.userPresets;
  presetLibrary.editedPresetName = undefined;
  optionsMenu.hidePopover();
  void storeUserPresets(remainingUserPresets);
});

powerButton.addEventListener('click', () => commitMix({ ...mix, enabled: !mix.enabled }));
renderUserPresetOptions();
adoptPresetAndRender();

async function connectToActiveTab() {
  try {
    tabId = await injectPlayerIntoActiveTab();
    await syncWithTab();
  } catch (error) {
    markTabUnreachable(error);
  }

  if (tabId !== undefined) {
    powerButton.disabled = mixControls.disabled = false;
    window.setInterval(() => {
      void syncWithTab();
    }, tabPollIntervalMs);
  }
}

await connectToActiveTab();
