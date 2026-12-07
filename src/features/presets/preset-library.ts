// Each preset library provides built-in and saved presets for one mode and matches them against the mix.

import type { PresetConfig } from './preset-library-config';
import { numberDuplicateNames } from './preset-names';
import { commitPresetChanges, loadPresetSnapshot, preparePresetChange } from './preset-storage';
import type { PresetName, PresetSnapshot, SavedPreset } from './preset-types';

const builtinOptionValue = (name: string) => `b:${name}`;
const userOptionValue = (id: string) => `m:${id}`;

function findPreset<T>(presets: PresetSnapshot<T>, id: string) {
  return Object.hasOwn(presets, id) ? presets[id] : undefined;
}

type PresetOption<T> = SavedPreset<T> & PresetName & { value: string; id?: string };
type UserPresetOption<T> = PresetOption<T> & { id: string };

export type PresetView = {
  selectedValue: string;
  unsavedValue?: string;
  canDelete: boolean;
};

export class PresetLibrary<T> {
  private userPresets: PresetSnapshot<T> = {};
  private readonly builtinOptions: readonly PresetOption<T>[];
  private savedOptions: readonly UserPresetOption<T>[] = [];

  constructor(private readonly config: PresetConfig<T>) {
    this.builtinOptions = Object.entries(config.builtins).map(([name, settings]) => ({
      name,
      value: builtinOptionValue(name),
      settings,
    }));
  }

  load() {
    const { mode, schema } = this.config;
    return loadPresetSnapshot(mode, schema, (stored) => this.replaceUserPresets(stored));
  }

  builtins() {
    return this.builtinOptions;
  }

  userOptions() {
    return this.savedOptions;
  }

  find(id: string) {
    return findPreset(this.userPresets, id);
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
    await commitPresetChanges(this.prepare((current) => ({ ...current, [id]: { name, settings: { ...settings } } })));
    return id;
  }

  prepareAdd(presets: readonly SavedPreset<T>[]) {
    const added = presets.map(
      ({ name, settings }) => [crypto.randomUUID(), { name, settings: { ...settings } }] as const,
    );
    return {
      ids: added.map(([id]) => id),
      change: added.length ? this.prepare((current) => ({ ...current, ...Object.fromEntries(added) })) : undefined,
    };
  }

  save(id: string, settings: T) {
    return commitPresetChanges(
      this.prepare((current) => {
        const preset = findPreset(current, id);
        return preset && { ...current, [id]: { ...preset, settings: { ...settings } } };
      }),
    );
  }

  rename(id: string, name: string) {
    return commitPresetChanges(
      this.prepare((current) => {
        const preset = findPreset(current, id);
        return preset && { ...current, [id]: { ...preset, name } };
      }),
    );
  }

  delete(id: string) {
    return commitPresetChanges(this.prepareDelete([id]));
  }

  prepareDelete(ids: readonly string[]) {
    if (!ids.length) return undefined;
    const removed = new Set(ids);
    return this.prepare((current) => {
      const remaining = Object.fromEntries(Object.entries(current).filter(([id]) => !removed.has(id)));
      return Object.keys(remaining).length === Object.keys(current).length ? undefined : remaining;
    });
  }

  private options(): PresetOption<T>[] {
    return [...this.builtinOptions, ...this.savedOptions];
  }

  private replaceUserPresets(presets: PresetSnapshot<T>) {
    this.savedOptions = numberDuplicateNames(
      Object.entries(presets).map(([id, preset]) => ({ ...preset, id, value: userOptionValue(id) })),
      ({ name }) => name,
    );
    this.userPresets = presets;
  }

  private prepare(change: (current: PresetSnapshot<T>) => PresetSnapshot<T> | undefined) {
    const { mode, schema } = this.config;
    return preparePresetChange(mode, schema, change, (next) => this.replaceUserPresets(next));
  }
}
