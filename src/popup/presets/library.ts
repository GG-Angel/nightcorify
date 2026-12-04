import type { PresetConfig } from './config';
import { loadPresets, writePresets } from './storage';

const builtinOptionPrefix = 'b:';
const userOptionPrefix = 'm:';
const builtinOptionValue = (name: string) => `${builtinOptionPrefix}${name}`;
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
    const stored = await loadPresets(this.config.storageKey, this.config.schema);
    if (stored !== undefined) this.userPresets = stored;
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
    return { selectedValue, canDelete: isUserOptionValue(selectedValue) };
  }

  rememberSelection(value: string) {
    if (
      this.editedName === undefined &&
      isUserOptionValue(value) &&
      Object.hasOwn(this.userPresets, userPresetNameOf(value))
    ) {
      this.setEditedName(userPresetNameOf(value));
    }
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
      await writePresets(this.config.storageKey, next);
      this.userPresets = next;
      if (this.selectionVersion === selectionVersion) this.editedName = editedName;
      else if (this.editedName !== undefined && !Object.hasOwn(next, this.editedName)) this.editedName = undefined;
    });
    this.pendingWrite = result.catch(() => {});
    return result;
  }
}
