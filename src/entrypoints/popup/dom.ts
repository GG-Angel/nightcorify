import { effects, limits, type SettingKey } from '../../settings';

function getPopupElement<T extends HTMLElement>(id: string, elementClass: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof elementClass)) throw new Error(`Missing popup element: ${id}`);
  return element;
}

export const mixControls = getPopupElement('controls', HTMLFieldSetElement);
export const powerButton = getPopupElement('power', HTMLButtonElement);
export const statusOutput = getPopupElement('status', HTMLOutputElement);
export const statusLight = getPopupElement('status-light', HTMLSpanElement);
const linearScale = (key: SettingKey) => ({
  ...limits[key],
  toSetting: (position: number) => position,
  toPosition: (value: number) => value,
});
const lowestTone = limits.tapeTone.min;
// Tone moves in octaves above its lowest cutoff, so each step sounds about as big as any other.
const toneScale = {
  min: 0,
  max: Math.log2(limits.tapeTone.max / lowestTone),
  step: 0.01,
  toSetting: (octaves: number) => lowestTone * 2 ** octaves,
  toPosition: (kHz: number) => Math.log2(kHz / lowestTone),
};
export const sliders = (
  ['speed', 'pitch', 'reverb', 'reverbDecay', 'tapeTone', 'tapeWow', 'delay', 'delayTime', 'delayFeedback'] as const
).map((key) => ({
  key,
  input: getPopupElement(key, HTMLInputElement),
  output: getPopupElement(`${key}-value`, HTMLOutputElement),
  scale: key === 'tapeTone' ? toneScale : linearScale(key),
}));
export const effectUnits = effects.map((effect) => ({
  effect,
  unit: getPopupElement(`${effect}-unit`, HTMLDivElement),
  toggle: getPopupElement(`${effect}-on`, HTMLInputElement),
  summary: getPopupElement(`${effect}-summary`, HTMLElement),
  moveHandle: getPopupElement(`${effect}-move`, HTMLButtonElement),
  header: getPopupElement(`${effect}-header`, HTMLElement),
}));
export const effectChain = getPopupElement('chain', HTMLDivElement);
export const presetPicker = getPopupElement('preset', HTMLSelectElement);
export const presetLabel = getPopupElement('preset-label', HTMLSpanElement);
export const presetLabelClip = getPopupElement('preset-clip', HTMLSpanElement);
export const builtinPresetGroup = getPopupElement('builtin', HTMLOptGroupElement);
export const userPresetGroup = getPopupElement('mine', HTMLOptGroupElement);
export const prevPresetButton = getPopupElement('prev', HTMLButtonElement);
export const nextPresetButton = getPopupElement('next', HTMLButtonElement);
export const saveButton = getPopupElement('save', HTMLButtonElement);
export const saveAsButton = getPopupElement('save-as', HTMLButtonElement);
export const initButton = getPopupElement('init', HTMLButtonElement);
export const saveCancelButton = getPopupElement('save-cancel', HTMLButtonElement);
export const presetRow = getPopupElement('preset-row', HTMLDivElement);
export const saveForm = getPopupElement('save-form', HTMLFormElement);
export const saveNameInput = getPopupElement('save-name', HTMLInputElement);
export const deleteButton = getPopupElement('delete', HTMLButtonElement);
export const optionsMenu = getPopupElement('menu', HTMLDivElement);
export const schemeButtons = [...getPopupElement('schemes', HTMLFieldSetElement).querySelectorAll('button')];
