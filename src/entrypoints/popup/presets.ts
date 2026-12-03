import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { warn } from '@/utils/log';
import {
  initLimitedSettings,
  initSettings,
  limitedPresets,
  LimitedSettingsSchema,
  presets,
  settingKeys,
  SettingsSchema,
  type LimitedSettings,
  type Settings,
} from '@/utils/settings';

type PresetConfig<T> = {
  initial: T;
  initialOption?: string;
  builtins: Record<string, T>;
  schema: v.GenericSchema<unknown, T>;
  storageKey: string;
  matches: (a: T, b: T) => boolean;
};

export const fullPresetConfig: PresetConfig<Settings> = {
  initial: initSettings,
  initialOption: 'init',
  builtins: presets,
  schema: SettingsSchema,
  storageKey: 'presets',
  matches: (a, b) =>
    a.preservePitch === b.preservePitch &&
    settingKeys.every((key) => a[key] === b[key]) &&
    a.chain.join() === b.chain.join(),
};

export const limitedPresetConfig: PresetConfig<LimitedSettings> = {
  initial: initLimitedSettings,
  builtins: limitedPresets,
  schema: LimitedSettingsSchema,
  storageKey: 'limitedPresets',
  matches: (a, b) => a.speed === b.speed && a.preservePitch === b.preservePitch,
};

const builtinOptionPrefix = 'b:';
const userOptionPrefix = 'm:';
export const builtinOptionValue = (name: string) => `${builtinOptionPrefix}${name}`;
const userOptionValue = (name: string) => `${userOptionPrefix}${name}`;
const isUserOptionValue = (optionValue: string) => optionValue.startsWith(userOptionPrefix);
export const userPresetNameOf = (userOptionValue: string) => userOptionValue.slice(userOptionPrefix.length);

export type PresetView = {
  selectedValue: string;
  unsavedValue?: string;
  canDelete: boolean;
};

export class PresetLibrary<T> {
  private userPresets: Record<string, T> = {};
  private editedName?: string;
  private selectionVersion = 0;
  private pendingWrite = Promise.resolve();
  private readonly builtinOptions: { name: string; value: string; settings: T }[];

  constructor(private readonly config: PresetConfig<T>) {
    this.builtinOptions = Object.entries(config.builtins).map(([name, settings]) => ({
      name,
      value: builtinOptionValue(name),
      settings,
    }));
  }

  get editedPresetName() {
    return this.editedName;
  }

  async load() {
    let stored: unknown;
    try {
      const { storageKey } = this.config;
      stored = (await browser.storage.local.get(storageKey))[storageKey];
    } catch (error) {
      warn('Could not load presets.', error);
      return;
    }
    if (stored === undefined) return;
    const parsed = v.safeParse(v.record(v.pipe(v.string(), v.maxLength(24)), this.config.schema), stored);
    if (parsed.success) this.userPresets = parsed.output;
    else warn('Could not load presets.', parsed.issues);
  }

  builtins() {
    return this.builtinOptions;
  }

  userOptions() {
    return Object.entries(this.userPresets).map(([name, settings]) => ({
      name,
      value: userOptionValue(name),
      settings,
    }));
  }

  view(settings: T): PresetView {
    if (this.editedName !== undefined) {
      const selectedValue = userOptionValue(this.editedName);
      const saved = this.userPresets[this.editedName];
      const unsavedValue = saved !== undefined && this.config.matches(saved, settings) ? undefined : selectedValue;
      return { selectedValue, unsavedValue, canDelete: true };
    }
    const match = this.options().find((option) => this.config.matches(option.settings, settings))?.value;
    const selectedValue =
      match ?? (this.config.matches(this.config.initial, settings) ? (this.config.initialOption ?? '') : '');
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
    return { ...this.config.initial };
  }

  async save(settings: T, name = this.editedName) {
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
    return [...this.builtinOptions, ...this.userOptions()];
  }

  private setEditedName(name: string | undefined) {
    this.editedName = name;
    this.selectionVersion++;
  }

  private write(
    change: (current: Record<string, T>) => Record<string, T>,
    editedName: string | undefined,
    selectionVersion: number,
  ) {
    const result = this.pendingWrite.then(async () => {
      const next = change(this.userPresets);
      await browser.storage.local.set({ [this.config.storageKey]: next });
      this.userPresets = next;
      if (this.selectionVersion === selectionVersion) this.editedName = editedName;
      else if (this.editedName !== undefined && !Object.hasOwn(next, this.editedName)) this.editedName = undefined;
    });
    // Keep later writes runnable after a failure; the caller still receives the rejection.
    this.pendingWrite = result.catch(() => {});
    return result;
  }
}
