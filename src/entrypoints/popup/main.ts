import { defaultMix, limits, type Command, type Mix, type Settings } from '../../settings';
import {
  deleteButton, effectToggles, mixControls, nextPresetButton, optionsMenu, powerButton, presetPicker, prevPresetButton,
  saveAsButton, saveButton, saveCancelButton, saveForm, saveNameInput, saveRow, sliders,
} from './dom';
import {
  adoptMatchingUserPreset, isUserOptionValue, loadUserPresets, neighborPresetOptionValue, persistUserPresets,
  presetLibrary, presetOptions, userPresetNameOf,
} from './presets';
import { renderBuiltinPresetOptions, renderMix, renderPlayerStatus, renderUserPresetOptions, showStatus } from './render';
import { initSchemes } from './scheme';
import { injectPlayerIntoActiveTab, sendCommandToPlayer } from './tab';
import './style.css';
import './schemes.css';

const defaultEffectLevel = 30;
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
  console.warn('[Nightcorify] Could not reach the tab player.', error);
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

for (const { key, input } of sliders) {
  const { min, max, step } = limits[key];
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.addEventListener('input', () => {
    commitMix({ ...mix, settings: { ...mix.settings, [key]: input.valueAsNumber } });
  });
}

// shortcut: the level an effect returns to lives only in this popup session; persist it if users miss it.
const levelBeforeTurnedOff: Partial<Settings> = {};
for (const { key, toggle } of effectToggles) {
  toggle.addEventListener('change', () => {
    if (!toggle.checked) levelBeforeTurnedOff[key] = mix.settings[key];
    const level = toggle.checked ? levelBeforeTurnedOff[key] ?? defaultEffectLevel : 0;
    commitMix({ ...mix, settings: { ...mix.settings, [key]: level } });
  });
}

function pickPreset(optionValue: string) {
  const option = presetOptions().find((candidate) => candidate.value === optionValue);
  if (!option) return;
  presetLibrary.editedPresetName = isUserOptionValue(optionValue) ? userPresetNameOf(optionValue) : undefined;
  commitMix({ enabled: true, settings: { ...option.settings } });
}

presetPicker.addEventListener('change', () => pickPreset(presetPicker.value));
for (const [button, step] of [[prevPresetButton, -1], [nextPresetButton, 1]] as const) {
  button.addEventListener('click', () => pickPreset(neighborPresetOptionValue(presetPicker.value, step)));
}

async function storeUserPresets(nextUserPresets: Record<string, Settings>) {
  presetLibrary.userPresets = nextUserPresets;
  renderUserPresetOptions();
  adoptPresetAndRender();
  try {
    await persistUserPresets();
  } catch (error) {
    console.warn('[Nightcorify] Could not store presets.', error);
    showStatus('Could not save presets.', 'notice');
  }
}

function setSaveFormOpen(isOpen: boolean) {
  saveForm.hidden = !isOpen;
  saveRow.hidden = isOpen;
  if (isOpen) {
    saveNameInput.value = presetLibrary.editedPresetName ?? '';
    saveNameInput.select();
  }
}

saveButton.addEventListener('click', () => {
  const { editedPresetName, userPresets } = presetLibrary;
  if (editedPresetName !== undefined) void storeUserPresets({ ...userPresets, [editedPresetName]: { ...mix.settings } });
});
saveAsButton.addEventListener('click', () => setSaveFormOpen(true));
saveCancelButton.addEventListener('click', () => setSaveFormOpen(false));
saveForm.addEventListener('keydown', (event) => { if (event.key === 'Escape') setSaveFormOpen(false); });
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
    window.setInterval(() => { void syncWithTab(); }, tabPollIntervalMs);
  }
}

await connectToActiveTab();
