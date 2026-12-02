import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { warn } from '@/utils/log';
import { initSettings, presets, settingKeys, SettingsSchema, type Settings } from '@/utils/settings';

const UserPresetsSchema = v.record(v.pipe(v.string(), v.maxLength(24)), SettingsSchema);
const haveSameSettings = (a: Settings | undefined, b: Settings) =>
  a !== undefined && settingKeys.every((key) => a[key] === b[key]) && a.chain.join() === b.chain.join();

const builtinOptionPrefix = 'b:';
const userOptionPrefix = 'm:';
export const builtinOptionValue = (name: string) => `${builtinOptionPrefix}${name}`;
const userOptionValue = (name: string) => `${userOptionPrefix}${name}`;
const isUserOptionValue = (optionValue: string) => optionValue.startsWith(userOptionPrefix);
export const userPresetNameOf = (userOptionValue: string) => userOptionValue.slice(userOptionPrefix.length);

const builtinOptions = Object.entries(presets).map(([name, settings]) => ({
  value: builtinOptionValue(name),
  settings,
}));

export type PresetView = {
  selectedValue: string;
  unsavedValue?: string;
  canDelete: boolean;
};

export class PresetLibrary {
  private userPresets: Record<string, Settings> = {};
  private editedName?: string;
  private selectionVersion = 0;
  private pendingWrite = Promise.resolve();

  get editedPresetName() {
    return this.editedName;
  }

  async load() {
    let stored: unknown;
    try {
      ({ presets: stored } = await browser.storage.local.get('presets'));
    } catch (error) {
      warn('Could not load presets.', error);
      return;
    }
    if (stored === undefined) return;
    const parsed = v.safeParse(UserPresetsSchema, stored);
    if (parsed.success) this.userPresets = parsed.output;
    else warn('Could not load presets.', parsed.issues);
  }

  userOptions() {
    return Object.entries(this.userPresets).map(([name, settings]) => ({
      name,
      value: userOptionValue(name),
      settings,
    }));
  }

  view(settings: Settings): PresetView {
    if (this.editedName !== undefined) {
      const selectedValue = userOptionValue(this.editedName);
      const unsavedValue = haveSameSettings(this.userPresets[this.editedName], settings) ? undefined : selectedValue;
      return { selectedValue, unsavedValue, canDelete: true };
    }
    const match = this.options().find((option) => haveSameSettings(option.settings, settings))?.value;
    const selectedValue = match ?? (haveSameSettings(initSettings, settings) ? 'init' : '');
    if (isUserOptionValue(selectedValue)) this.setEditedName(userPresetNameOf(selectedValue));
    return { selectedValue, canDelete: this.editedName !== undefined };
  }

  pick(optionValue: string) {
    const option = this.options().find((candidate) => candidate.value === optionValue);
    if (!option) return;
    this.setEditedName(isUserOptionValue(optionValue) ? userPresetNameOf(optionValue) : undefined);
    return { ...option.settings };
  }

  pickNeighbor(optionValue: string, step: number) {
    const options = this.options();
    const index = options.findIndex((option) => option.value === optionValue);
    const startIndex = index < 0 && step < 0 ? 0 : index;
    const option = options[(startIndex + step + options.length) % options.length];
    if (option) return this.pick(option.value);
  }

  init() {
    this.setEditedName(undefined);
    return { ...initSettings };
  }

  async save(settings: Settings, name = this.editedName) {
    if (name === undefined) return;
    const selectionVersion = this.selectionVersion;
    await this.write((current) => ({ ...current, [name]: { ...settings } }), name, selectionVersion);
  }

  async deleteEdited() {
    const name = this.editedName;
    if (name === undefined) return;
    await this.write(({ [name]: _deleted, ...remaining }) => remaining, undefined, this.selectionVersion);
  }

  private options() {
    return [...builtinOptions, ...this.userOptions()];
  }

  private setEditedName(name: string | undefined) {
    this.editedName = name;
    this.selectionVersion++;
  }

  private write(
    change: (current: Record<string, Settings>) => Record<string, Settings>,
    editedName: string | undefined,
    selectionVersion: number,
  ) {
    const result = this.pendingWrite.then(async () => {
      const next = change(this.userPresets);
      await browser.storage.local.set({ presets: next });
      this.userPresets = next;
      if (this.selectionVersion === selectionVersion) this.editedName = editedName;
      else if (this.editedName !== undefined && !Object.hasOwn(next, this.editedName)) this.editedName = undefined;
    });
    // Keep later writes runnable after a failure; the caller still receives the rejection.
    this.pendingWrite = result.catch(() => {});
    return result;
  }
}
