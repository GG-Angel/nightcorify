import type { LimitedSettings, Settings } from '@/mix/settings';
import type { Mix, Mode } from '@/mix/state';
import { warn } from '@/utils/log';
import { getPopupElement } from '../element';
import { showStatus } from '../status';
import { fullPresetConfig, limitedPresetConfig } from './config';
import { PresetLibrary, userPresetNameOf, type PresetView } from './library';

const presetPicker = getPopupElement('preset', HTMLSelectElement);
const presetLabel = getPopupElement('preset-label', HTMLSpanElement);
const presetLabelClip = getPopupElement('preset-clip', HTMLSpanElement);
const builtinPresetGroup = getPopupElement('builtin', HTMLOptGroupElement);
const userPresetGroup = getPopupElement('mine', HTMLOptGroupElement);
const prevPresetButton = getPopupElement('prev', HTMLButtonElement);
const nextPresetButton = getPopupElement('next', HTMLButtonElement);
const saveButton = getPopupElement('save', HTMLButtonElement);
const saveAsButton = getPopupElement('save-as', HTMLButtonElement);
const initButton = getPopupElement('init', HTMLButtonElement);
const saveCancelButton = getPopupElement('save-cancel', HTMLButtonElement);
const presetRow = getPopupElement('preset-row', HTMLDivElement);
const saveForm = getPopupElement('save-form', HTMLFormElement);
const saveNameInput = getPopupElement('save-name', HTMLInputElement);
const deleteButton = getPopupElement('delete', HTMLButtonElement);
const optionsMenu = getPopupElement('menu', HTMLDivElement);

const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

function renderBuiltinPresetOptions(options: readonly { name: string; value: string }[]) {
  builtinPresetGroup.replaceChildren(...options.map(({ name, value }) => new Option(capitalize(name), value)));
}

function renderUserPresetOptions(options: readonly { name: string; value: string }[]) {
  userPresetGroup.replaceChildren(...options.map(({ name, value }) => new Option(name, value)));
  userPresetGroup.hidden = !userPresetGroup.childElementCount;
}

function renderPresetPicker({ selectedValue, unsavedValue, canDelete }: PresetView) {
  markUnsavedOption(unsavedValue);
  if (presetPicker.value !== selectedValue) presetPicker.value = selectedValue;
  const label = presetPicker.selectedOptions[0]?.text ?? '';
  if (presetLabel.textContent !== label) presetLabel.textContent = label;
  saveButton.disabled = unsavedValue === undefined;
  deleteButton.disabled = !canDelete;
}

const marqueePixelsPerSecond = 25;
const marqueePauseMs = 3000;
const marqueeFadePx = 12;
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
new ResizeObserver(() => {
  for (const animation of [...presetLabel.getAnimations(), ...presetLabelClip.getAnimations()]) animation.cancel();
  const overflow = presetLabel.offsetWidth - presetLabelClip.clientWidth;
  const fade = `${marqueeFadePx}px`;
  presetLabelClip.style.setProperty('--fade-right', overflow > 0 ? fade : '0px');
  if (overflow <= 0 || prefersReducedMotion.matches) return;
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
  for (const option of userPresetGroup.children) {
    if (!(option instanceof HTMLOptionElement)) continue;
    const label = userPresetNameOf(option.value) + (option.value === unsavedOptionValue ? ' *' : '');
    if (option.text !== label) option.text = label;
  }
}

export function createPresetPicker(readMix: () => Mix, commit: (mix: Mix) => void) {
  const fullPresets = new PresetLibrary(fullPresetConfig);
  const limitedPresets = new PresetLibrary(limitedPresetConfig);
  let renderedMode: Mode | undefined;

  function currentLibrary() {
    return readMix().mode === 'full' ? fullPresets : limitedPresets;
  }

  function render(mix: Mix) {
    if (renderedMode !== mix.mode) {
      renderedMode = mix.mode;
      setSaveFormOpen(false);
      const library = mix.mode === 'full' ? fullPresets : limitedPresets;
      renderBuiltinPresetOptions(library.builtins());
      renderUserPresetOptions(library.userOptions());
    }
    renderPresetPicker(mix.mode === 'full' ? fullPresets.view(mix.settings) : limitedPresets.view(mix.settings));
  }

  function applyPreset(settings: Settings | LimitedSettings | undefined, enabled = true) {
    if (!settings) return;
    if ('chain' in settings) commit({ enabled, mode: 'full', settings });
    else commit({ enabled, mode: 'limited', settings });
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
    render(readMix());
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
    const mix = readMix();
    void updateStoredPresets(
      mix.mode === 'full' ? fullPresets.save(mix.settings, name) : limitedPresets.save(mix.settings, name),
    );
  }

  function bind() {
    presetPicker.addEventListener('change', () => applyPreset(currentLibrary().pick(presetPicker.value)));
    for (const [button, step] of [
      [prevPresetButton, -1],
      [nextPresetButton, 1],
    ] as const) {
      button.addEventListener('click', () => applyPreset(currentLibrary().pickNeighbor(presetPicker.value, step)));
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
      applyPreset(currentLibrary().init(), readMix().enabled);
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
  }

  return {
    load: () => Promise.all([fullPresets.load(), limitedPresets.load()]),
    bind,
    render,
  };
}
