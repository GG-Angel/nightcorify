import * as v from 'valibot';
import { browser } from 'wxt/browser';
import {
  defaultReverbDecay,
  effectBypass,
  effects,
  limits,
  presets,
  SettingsSchema,
  type Settings,
} from '../../settings';

// Presets saved before an effect setting existed load with it as it used to sound.
const { entries } = SettingsSchema;
const StoredSettingsSchema = v.object({
  ...entries,
  reverbDecay: v.optional(entries.reverbDecay, defaultReverbDecay),
  lofiBits: v.optional(entries.lofiBits, effectBypass.lofi.lofiBits),
  lofiRate: v.optional(entries.lofiRate, effectBypass.lofi.lofiRate),
  lofiNoise: v.optional(entries.lofiNoise, effectBypass.lofi.lofiNoise),
  chain: v.optional(entries.chain, () => [...effects]),
});
const UserPresetsSchema = v.record(v.pipe(v.string(), v.maxLength(24)), StoredSettingsSchema);
const settingKeys = Object.keys(limits) as (keyof typeof limits)[];
// Every setting counts, including ones a preset leaves at zero, and so does the effect order.
const haveSameSettings = (a: Settings | undefined, b: Settings) =>
  a !== undefined && settingKeys.every((key) => a[key] === b[key]) && a.chain.join() === b.chain.join();

// Picker option values carry a prefix so a user preset can share a built-in preset's name.
const builtinOptionPrefix = 'b:';
const userOptionPrefix = 'm:';
export const builtinOptionValue = (name: string) => `${builtinOptionPrefix}${name}`;
export const userOptionValue = (name: string) => `${userOptionPrefix}${name}`;
export const isUserOptionValue = (optionValue: string) => optionValue.startsWith(userOptionPrefix);
export const userPresetNameOf = (userOptionValue: string) => userOptionValue.slice(userOptionPrefix.length);

export const presetLibrary = {
  userPresets: {} as Record<string, Settings>,
  // The user preset that Save overwrites: the last one picked or saved.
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
  return presetOptions().find((option) => haveSameSettings(option.settings, settings))?.value;
}

// A user preset with unsaved changes stays selected and marked, since Save still writes to it.
export const hasUnsavedPresetChanges = (settings: Settings) =>
  presetLibrary.editedPresetName !== undefined &&
  !haveSameSettings(presetLibrary.userPresets[presetLibrary.editedPresetName], settings);

// A reopened popup only knows the tab's settings, so a matching user preset becomes the one Save edits.
export function adoptMatchingUserPreset(settings: Settings) {
  const matchingValue = matchingPresetOptionValue(settings);
  if (presetLibrary.editedPresetName === undefined && matchingValue !== undefined && isUserOptionValue(matchingValue)) {
    presetLibrary.editedPresetName = userPresetNameOf(matchingValue);
  }
}

export function neighborPresetOptionValue(optionValue: string, step: number) {
  const options = presetOptions();
  const index = options.findIndex((option) => option.value === optionValue);
  // From Custom (-1), ▶ lands on the first preset and ◀ wraps from 0 to the last.
  const startIndex = index < 0 && step < 0 ? 0 : index;
  return options[(startIndex + step + options.length) % options.length]?.value ?? '';
}
