import { availableEffects } from '@/model/effect-availability';
import { effectId, limits, settingKeys, type SettingKey } from '@/model/settings';
import { getPopupElement } from '../shared/get-popup-element';

export const mixControls = getPopupElement('controls', HTMLFieldSetElement);
export const powerButton = getPopupElement('power', HTMLButtonElement);
export const preservePitchInput = getPopupElement('preserve-pitch', HTMLInputElement);
export const resultingPitch = getPopupElement('resulting-pitch', HTMLOutputElement);
export const effectsHeading = getPopupElement('effects-heading', HTMLHeadingElement);
export const effectChain = getPopupElement('chain', HTMLDivElement);

const linearScale = (key: SettingKey) => ({
  ...limits[key],
  toSetting: (position: number) => position,
  toPosition: (value: number) => value,
});
const toneStepOctaves = 0.01;
const toneScale = ({ min: lowestTone, max }: typeof limits.tapeTone) => ({
  min: 0,
  max: Math.log2(max / lowestTone),
  step: toneStepOctaves,
  toSetting: (octaves: number) => lowestTone * 2 ** octaves,
  toPosition: (kHz: number) => Math.log2(kHz / lowestTone),
});

if (import.meta.env.FIREFOX) getPopupElement(`${effectId.pitch}-unit`, HTMLDivElement).remove();

export const sliders = settingKeys
  .filter((key) => !import.meta.env.FIREFOX || key !== 'pitchShift')
  .map((key) => ({
    key,
    input: getPopupElement(key, HTMLInputElement),
    output: getPopupElement(`${key}-value`, HTMLOutputElement),
    scale: key === 'tapeTone' || key === 'distortionTone' ? toneScale(limits[key]) : linearScale(key),
  }));
export const effectUnits = availableEffects.map((effect) => ({
  effect,
  unit: getPopupElement(`${effect}-unit`, HTMLDivElement),
  toggle: getPopupElement(`${effect}-on`, HTMLInputElement),
  summary: getPopupElement(`${effect}-summary`, HTMLElement),
  moveHandle: getPopupElement(`${effect}-move`, HTMLButtonElement),
  header: getPopupElement(`${effect}-header`, HTMLElement),
}));
