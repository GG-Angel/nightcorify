import type { PresetConfig } from './config';
import { loadPresets, writePresets } from './storage';
import type { PresetName, SavedPreset } from './types';

const builtinOptionValue = (name: string) => `b:${name}`;
const userOptionValue = (id: string) => `m:${id}`;

type PresetOption<T> = SavedPreset<T> & PresetName & { value: string; id?: string };
type UserPresetOption<T> = PresetOption<T> & { id: string };

export type PresetView = {
  selectedValue: string;
  unsavedValue?: string;
  canDelete: boolean;
};

export class PresetLibrary<T> {
  private userPresets: Record<string, SavedPreset<T>> = {};
  private pendingWrite = Promise.resolve();
  private readonly builtinOptions: readonly PresetOption<T>[];
  private savedOptions: readonly UserPresetOption<T>[] = [];

  constructor(private readonly config: PresetConfig<T>) {
    this.builtinOptions = Object.entries(config.builtins).map(([name, settings]) => ({
      name,
      value: builtinOptionValue(name),
      settings,
    }));
  }

  async load() {
    const stored = await loadPresets(this.config.storageKey, this.config.schema);
    if (stored === undefined) return false;
    this.replaceUserPresets(stored);
    return true;
  }

  builtins() {
    return this.builtinOptions;
  }

  userOptions() {
    return this.savedOptions;
  }

  find(id: string) {
    return Object.hasOwn(this.userPresets, id) ? this.userPresets[id] : undefined;
  }

  has(id: string) {
    return Object.hasOwn(this.userPresets, id);
  }

  view(settings: T, id?: string): PresetView {
    const saved = id === undefined ? undefined : this.find(id);
    if (id !== undefined && saved) {
      const selectedValue = userOptionValue(id);
      const unsavedValue = this.config.matches(saved.settings, settings) ? undefined : selectedValue;
      return { selectedValue, unsavedValue, canDelete: true };
    }

    const match = this.builtinOptions.find((option) => this.config.matches(option.settings, settings));
    const selectedValue =
      match?.value ?? (this.config.matches(this.config.initial, settings) ? (this.config.initialOption ?? '') : '');
    return { selectedValue, canDelete: false };
  }

  pick(value: string) {
    return this.options().find((option) => option.value === value);
  }

  pickNeighbor(value: string, step: number) {
    const options = this.options();
    const index = options.findIndex((option) => option.value === value);
    const startIndex = index < 0 && step < 0 ? 0 : index;
    return options[(startIndex + step + options.length) % options.length];
  }

  init() {
    return { ...this.config.initial };
  }

  async saveAs(settings: T, name: string) {
    const id = crypto.randomUUID();
    await this.write((current) => ({ ...current, [id]: { name, settings: { ...settings } } }));
    return id;
  }

  save(id: string, settings: T) {
    return this.write((current) => {
      const preset = this.find(id);
      return preset && { ...current, [id]: { ...preset, settings: { ...settings } } };
    });
  }

  delete(id: string) {
    return this.write(({ [id]: deleted, ...remaining }) => (deleted ? remaining : undefined));
  }

  private options(): PresetOption<T>[] {
    return [...this.builtinOptions, ...this.savedOptions];
  }

  private replaceUserPresets(presets: Record<string, SavedPreset<T>>) {
    const entries = Object.entries(presets);
    const counts = new Map<string, number>();
    const numbers = new Map<string, number>();
    for (const [, { name }] of entries) counts.set(name, (counts.get(name) ?? 0) + 1);
    this.savedOptions = entries.map(([id, preset]) => {
      const { name } = preset;
      const duplicateNumber = counts.get(name) === 1 ? undefined : (numbers.get(name) ?? 0) + 1;
      if (duplicateNumber !== undefined) numbers.set(name, duplicateNumber);
      return { ...preset, id, value: userOptionValue(id), duplicateNumber };
    });
    this.userPresets = presets;
  }

  private write(change: (current: Record<string, SavedPreset<T>>) => Record<string, SavedPreset<T>> | undefined) {
    const result = this.pendingWrite.then(async () => {
      const next = change(this.userPresets);
      if (!next) return false;
      await writePresets(this.config.storageKey, next);
      this.replaceUserPresets(next);
      return true;
    });
    this.pendingWrite = result.then(
      () => {},
      () => {},
    );
    return result;
  }
}
