import { isEffectOn, presets, type Effect, type Mix, type PlayerState, type Settings } from '../../settings';
import {
  builtinPresetGroup,
  deleteButton,
  effectChain,
  effectUnits,
  powerButton,
  presetLabel,
  presetLabelClip,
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
  for (const { key, input, output, scale } of sliders) {
    input.value = String(scale.toPosition(settings[key]));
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
  const label = presetPicker.selectedOptions[0]?.text ?? '';
  if (presetLabel.textContent !== label) presetLabel.textContent = label;
  saveButton.disabled = unsavedOptionValue === undefined;
  deleteButton.disabled = editedPresetName === undefined;
}

const marqueePixelsPerSecond = 25;
const marqueePauseMs = 3000;
const marqueeFadePx = 12;
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// A name too long to fit scrolls to its end and back, pausing at each end.
// Also fires once the pixel font loads, which changes the label's width.
new ResizeObserver(() => {
  for (const animation of [...presetLabel.getAnimations(), ...presetLabelClip.getAnimations()]) animation.cancel();
  const overflow = presetLabel.offsetWidth - presetLabelClip.clientWidth;
  const fade = `${marqueeFadePx}px`;
  // A clipped name fades out at the cut edge instead of stopping mid-glyph.
  presetLabelClip.style.setProperty('--fade-right', overflow > 0 ? fade : '0px');
  if (overflow <= 0 || prefersReducedMotion.matches) return;
  // Each alternating pass holds half a pause at both ends, so every turnaround waits a full pause.
  const passMs = (overflow / marqueePixelsPerSecond) * 1000 + marqueePauseMs;
  const hold = marqueePauseMs / 2 / passMs;
  const timing = { duration: passMs, iterations: Infinity, direction: 'alternate' } as const;
  const end = `${-overflow}px`;
  presetLabel.animate(
    [
      { translate: '0', offset: 0 },
      { translate: '0', offset: hold },
      { translate: end, offset: 1 - hold },
      { translate: end, offset: 1 },
    ],
    timing,
  );
  // An edge fades once text has scrolled past it, and stops fading as the name's end arrives there.
  const fadeTurn = hold + (1 - 2 * hold) * Math.min(marqueeFadePx / overflow, 0.5);
  presetLabelClip.animate(
    [
      { '--fade-left': '0px', '--fade-right': fade, offset: 0 },
      { '--fade-left': '0px', '--fade-right': fade, offset: hold },
      { '--fade-left': fade, '--fade-right': fade, offset: fadeTurn },
      { '--fade-left': fade, '--fade-right': fade, offset: 1 - fadeTurn },
      { '--fade-left': fade, '--fade-right': '0px', offset: 1 - hold },
      { '--fade-left': fade, '--fade-right': '0px', offset: 1 },
    ],
    timing,
  );
}).observe(presetLabel);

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
