import { effects, limits, settingKeys, type SettingKey } from '@/utils/settings';

function getPopupElement<T extends HTMLElement>(id: string, elementClass: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof elementClass)) throw new Error(`Missing popup element: ${id}`);
  return element;
}

export const mixControls = getPopupElement('controls', HTMLFieldSetElement);
export const powerButton = getPopupElement('power', HTMLButtonElement);
export const statusOutput = getPopupElement('status', HTMLOutputElement);
export const statusLight = getPopupElement('status-light', HTMLSpanElement);
export const statusDetail = getPopupElement('status-detail', HTMLParagraphElement);
export const pitchRow = getPopupElement('pitch-row', HTMLDivElement);
export const pitchMethodRow = getPopupElement('pitch-method-row', HTMLDivElement);
export const pitchMethod = getPopupElement('pitch-method', HTMLSelectElement);
export const preservePitchRow = getPopupElement('preserve-pitch-row', HTMLDivElement);
export const preservePitchInput = getPopupElement('preserve-pitch', HTMLInputElement);
export const resultingPitch = getPopupElement('resulting-pitch', HTMLOutputElement);
export const effectsHeading = getPopupElement('effects-heading', HTMLHeadingElement);
const linearScale = (key: SettingKey) => ({
  ...limits[key],
  toSetting: (position: number) => position,
  toPosition: (value: number) => value,
});
const lowestTone = limits.tapeTone.min;
const toneScale = {
  min: 0,
  max: Math.log2(limits.tapeTone.max / lowestTone),
  step: 0.01,
  toSetting: (octaves: number) => lowestTone * 2 ** octaves,
  toPosition: (kHz: number) => Math.log2(kHz / lowestTone),
};
export const sliders = settingKeys.map((key) => ({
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
