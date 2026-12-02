import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { initSettings, presets, settingKeys, SettingsSchema, type Settings } from '../../settings';

const UserPresetsSchema = v.record(v.pipe(v.string(), v.maxLength(24)), SettingsSchema);
export const haveSameSettings = (a: Settings | undefined, b: Settings) =>
  a !== undefined && settingKeys.every((key) => a[key] === b[key]) && a.chain.join() === b.chain.join();

const builtinOptionPrefix = 'b:';
const userOptionPrefix = 'm:';
export const builtinOptionValue = (name: string) => `${builtinOptionPrefix}${name}`;
export const userOptionValue = (name: string) => `${userOptionPrefix}${name}`;
export const isUserOptionValue = (optionValue: string) => optionValue.startsWith(userOptionPrefix);
export const userPresetNameOf = (userOptionValue: string) => userOptionValue.slice(userOptionPrefix.length);

export const presetLibrary = {
  userPresets: {} as Record<string, Settings>,
  editedPresetName: undefined as string | undefined,
};

export async function loadUserPresets() {
  const stored = await browser.storage.local.get('presets').catch(() => ({}) as Record<string, unknown>);
  const parsed = v.safeParse(UserPresetsSchema, stored.presets);
  if (parsed.success) presetLibrary.userPresets = parsed.output;
}

export const persistUserPresets = () => browser.storage.local.set({ presets: presetLibrary.userPresets });

export function presetOptions() {
  return [
    ...Object.entries(presets).map(([name, settings]) => ({ value: builtinOptionValue(name), settings })),
    ...Object.entries(presetLibrary.userPresets).map(([name, settings]) => ({
      value: userOptionValue(name),
      settings,
    })),
  ];
}

export function matchingPresetOptionValue(settings: Settings) {
  const { userPresets, editedPresetName } = presetLibrary;
  if (editedPresetName !== undefined && haveSameSettings(userPresets[editedPresetName], settings))
    return userOptionValue(editedPresetName);
  const match = presetOptions().find((option) => haveSameSettings(option.settings, settings))?.value;
  return match ?? (haveSameSettings(initSettings, settings) ? 'init' : undefined);
}

export function adoptMatchingUserPreset(settings: Settings) {
  const matchingValue = matchingPresetOptionValue(settings);
  if (presetLibrary.editedPresetName === undefined && matchingValue !== undefined && isUserOptionValue(matchingValue)) {
    presetLibrary.editedPresetName = userPresetNameOf(matchingValue);
  }
}

export function neighborPresetOptionValue(optionValue: string, step: number) {
  const options = presetOptions();
  const index = options.findIndex((option) => option.value === optionValue);
  const startIndex = index < 0 && step < 0 ? 0 : index;
  return options[(startIndex + step + options.length) % options.length]?.value ?? '';
}
