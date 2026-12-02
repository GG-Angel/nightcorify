import { isEffectOn, presets, type Effect, type Mix, type PlayerState, type Settings } from '../../settings';
import {
  builtinPresetGroup,
  deleteButton,
  effectChain,
  effectUnits,
  powerButton,
  presetPicker,
  saveButton,
  sliders,
  statusLight,
  statusOutput,
  userPresetGroup,
} from './dom';
import { describePlayerState, formatSetting, summarizeEffect } from './format';
import {
  builtinOptionValue,
  hasUnsavedPresetChanges,
  matchingPresetOptionValue,
  presetLibrary,
  userOptionValue,
  userPresetNameOf,
} from './presets';

const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

export function renderBuiltinPresetOptions() {
  builtinPresetGroup.append(
    ...Object.keys(presets).map((name) => new Option(capitalize(name), builtinOptionValue(name))),
  );
}

export function renderUserPresetOptions() {
  userPresetGroup.replaceChildren(
    ...Object.keys(presetLibrary.userPresets).map((name) => new Option(name, userOptionValue(name))),
  );
  userPresetGroup.hidden = !userPresetGroup.childElementCount;
}

export function renderMix(mix: Mix) {
  powerButton.setAttribute('aria-pressed', String(mix.enabled));
  renderSliders(mix.settings);
  renderEffectToggles(mix.settings);
  renderEffectChain(mix.settings.chain);
  renderPresetPicker(mix.settings);
}

function renderSliders(settings: Settings) {
  for (const { key, input, output } of sliders) {
    input.value = String(settings[key]);
    output.value = formatSetting[key](settings[key]);
    input.setAttribute('aria-valuetext', output.value);
  }
}

function renderEffectToggles(settings: Settings) {
  for (const { effect, toggle, summary } of effectUnits) {
    toggle.checked = isEffectOn(effect, settings);
    summary.textContent = toggle.checked ? summarizeEffect[effect](settings) : 'off';
  }
}

function renderEffectChain(chain: Effect[]) {
  const units = chain.map((effect) => effectUnits.find((unit) => unit.effect === effect)?.unit);
  if (units.every((unit, index) => effectChain.children[index] === unit)) return;
  // Moving a unit blurs the handle inside it, which keyboard reordering keeps using.
  const focused = document.activeElement;
  effectChain.append(...units.filter((unit) => unit !== undefined));
  if (focused instanceof HTMLElement) focused.focus();
}

function renderPresetPicker(settings: Settings) {
  const { editedPresetName } = presetLibrary;
  const unsavedOptionValue =
    editedPresetName !== undefined && hasUnsavedPresetChanges(settings) ? userOptionValue(editedPresetName) : undefined;
  markUnsavedOption(unsavedOptionValue);
  const selectedOptionValue = unsavedOptionValue ?? matchingPresetOptionValue(settings) ?? '';
  if (presetPicker.value !== selectedOptionValue) presetPicker.value = selectedOptionValue;
  saveButton.disabled = unsavedOptionValue === undefined;
  deleteButton.disabled = editedPresetName === undefined;
}

function markUnsavedOption(unsavedOptionValue: string | undefined) {
  // Write only real changes: touching the list during a poll refreshes an open dropdown and can swallow the pick.
  for (const option of userPresetGroup.children) {
    if (!(option instanceof HTMLOptionElement)) continue;
    const label = userPresetNameOf(option.value) + (option.value === unsavedOptionValue ? ' *' : '');
    if (option.text !== label) option.text = label;
  }
}

export function showStatus(text: string, lightMode: 'off' | 'live' | 'notice') {
  if (statusOutput.value !== text) statusOutput.value = text;
  statusLight.dataset.mode = lightMode;
}

export function renderPlayerStatus(state: PlayerState) {
  showStatus(describePlayerState(state), state.phase === 'off' || state.phase === 'live' ? state.phase : 'notice');
}
