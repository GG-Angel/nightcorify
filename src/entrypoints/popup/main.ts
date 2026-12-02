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

// What an effect switches on to before the user has set it in this popup.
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

// Sends local edits when there are any, otherwise reads the tab's state.
async function syncWithTab() {
  if (tabId === undefined || isRequestInFlight) return;
  const command: Command = hasUnsentChanges ? { type: 'nightcorify:set', ...mix } : { type: 'nightcorify:get' };
  isRequestInFlight = true;
  hasUnsentChanges = false;
  try {
    const tabState = await sendCommandToPlayer(tabId, command);
    // An edit made while waiting is newer than this reply.
    if (!hasUnsentChanges) {
      mix = tabState;
      adoptPresetAndRender();
      renderPlayerStatus(tabState);
    }
  } catch (error) {
    markTabUnreachable(error);
  } finally {
    isRequestInFlight = false;
    if (hasUnsentChanges && tabId !== undefined) void syncWithTab();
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

// shortcut: the settings an effect returns to live only in this popup session; persist them if users miss it.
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

// Units slide into their new places on every reorder; reduced motion turns this off.
autoAnimate(effectChain, { duration: 150 });

// A press on the grip or the row becomes a drag once it moves this far; shorter, it stays a click.
const dragThresholdPx = 4;
let pressedUnit: { effect: Effect; startY: number; isDragging: boolean } | undefined;
// The click that ends a row drag must not also fold or unfold that unit.
let isClickAfterDrag = false;

for (const { effect, moveHandle, header } of effectUnits) {
  moveHandle.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    moveEffect(effect, mix.settings.chain.indexOf(effect) + step);
  });
  // Pointer events rather than HTML drag and drop, which grabs the sliders inside a unit and is unreliable in popups.
  for (const dragZone of [moveHandle, header]) {
    dragZone.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || mixControls.disabled) return;
      pressedUnit = { effect, startY: event.clientY, isDragging: false };
    });
  }
}

function setDragging(isDragging: boolean) {
  effectChain.toggleAttribute('data-dragging', isDragging);
}

document.addEventListener('pointermove', (event) => {
  if (!pressedUnit) return;
  // The button came up outside the popup, where no pointerup reached it.
  if (!event.buttons) {
    pressedUnit = undefined;
    setDragging(false);
    return;
  }
  if (!pressedUnit.isDragging && Math.abs(event.clientY - pressedUnit.startY) < dragThresholdPx) return;
  pressedUnit.isDragging = true;
  setDragging(true);
  const draggedEffect = pressedUnit.effect;
  // The dragged unit goes after every other unit whose middle is above the pointer.
  const index = effectUnits.filter(({ effect, unit }) => {
    const { top, height } = unit.getBoundingClientRect();
    return effect !== draggedEffect && top + height / 2 < event.clientY;
  }).length;
  moveEffect(draggedEffect, index);
});
document.addEventListener('pointerup', () => {
  // The click, if any, follows pointerup in the same input sequence, so the flag never outlives it.
  if (pressedUnit?.isDragging) {
    isClickAfterDrag = true;
    setTimeout(() => {
      isClickAfterDrag = false;
    });
  }
  pressedUnit = undefined;
  setDragging(false);
});
document.addEventListener('pointercancel', () => {
  pressedUnit = undefined;
  setDragging(false);
});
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

function saveEditedPreset() {
  const { editedPresetName, userPresets } = presetLibrary;
  if (editedPresetName !== undefined)
    void storeUserPresets({ ...userPresets, [editedPresetName]: { ...mix.settings } });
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
  // Hidden first: closing the menu hands focus back to its button, and the name field must win it.
  optionsMenu.hidePopover();
  setSaveFormOpen(true);
});
// Starts a new, unnamed patch, so only Save as… can keep it.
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
  void storeUserPresets({ ...presetLibrary.userPresets, [presetName]: { ...mix.settings } });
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
