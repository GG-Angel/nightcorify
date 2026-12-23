// Each preset library provides built-in and saved presets for one mode and matches them against the mix.

import { numberDuplicateNames } from '@nightcorify/formats/presets/preset-names';
import type { PresetName, PresetSnapshot, SavedPreset } from '@nightcorify/formats/presets/preset-types';
import type { PresetConfig } from './preset-library-config';
import { commitPresetChanges, loadPresetSnapshot, type PresetChange, preparePresetChange } from './preset-storage';

const builtinOptionValue = (name: string) => `b:${name}`;
const userOptionValue = (id: string) => `m:${id}`;

function findPreset<T>(presets: PresetSnapshot<T>, id: string) {
  return Object.hasOwn(presets, id) ? presets[id] : undefined;
}

type PresetOption<T> = SavedPreset<T> & PresetName & { value: string; id?: string };
type UserPresetOption<T> = PresetOption<T> & { id: string };

export interface PreparedAdd {
  ids: string[];
  change: PresetChange | undefined;
}

export interface PresetView {
  selectedValue: string;
  unsavedValue?: string | undefined;
  canDelete: boolean;
}

export class PresetLibrary<T> {
  private userPresets: PresetSnapshot<T> = {};
  private readonly builtinOptions: readonly PresetOption<T>[];
  private savedOptions: readonly UserPresetOption<T>[] = [];
  private readonly config: PresetConfig<T>;

  constructor(config: PresetConfig<T>) {
    this.config = config;
    this.builtinOptions = Object.entries(config.builtins).map(([name, settings]) => ({
      name,
      value: builtinOptionValue(name),
      settings,
    }));
  }

  load(): Promise<boolean> {
    const { mode, schema } = this.config;
    return loadPresetSnapshot(mode, schema, (stored) => this.replaceUserPresets(stored));
  }

  builtins(): readonly PresetOption<T>[] {
    return this.builtinOptions;
  }

  userOptions(): readonly UserPresetOption<T>[] {
    return this.savedOptions;
  }

  find(id: string): SavedPreset<T> | undefined {
    return findPreset(this.userPresets, id);
  }

  has(id: string): boolean {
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

  pick(value: string): PresetOption<T> | undefined {
    return this.options().find((option) => option.value === value);
  }

  pickNeighbor(value: string, step: number): PresetOption<T> | undefined {
    const options = this.options();
    const index = options.findIndex((option) => option.value === value);
    const startIndex = index < 0 && step < 0 ? 0 : index;
    return options[(startIndex + step + options.length) % options.length];
  }

  init(): T {
    return { ...this.config.initial };
  }

  async saveAs(settings: T, name: string): Promise<string> {
    const id = crypto.randomUUID();
    await commitPresetChanges(this.prepare((current) => ({ ...current, [id]: { name, settings: { ...settings } } })));
    return id;
  }

  prepareAdd(presets: readonly SavedPreset<T>[]): PreparedAdd {
    const added = presets.map(
      ({ name, settings }) => [crypto.randomUUID(), { name, settings: { ...settings } }] as const,
    );
    return {
      ids: added.map(([id]) => id),
      change: added.length ? this.prepare((current) => ({ ...current, ...Object.fromEntries(added) })) : undefined,
    };
  }

  save(id: string, settings: T): Promise<boolean> {
    return commitPresetChanges(
      this.prepare((current) => {
        const preset = findPreset(current, id);
        return preset && { ...current, [id]: { ...preset, settings: { ...settings } } };
      }),
    );
  }

  rename(id: string, name: string): Promise<boolean> {
    return commitPresetChanges(
      this.prepare((current) => {
        const preset = findPreset(current, id);
        return preset && { ...current, [id]: { ...preset, name } };
      }),
    );
  }

  delete(id: string): Promise<boolean> {
    return commitPresetChanges(this.prepareDelete([id]));
  }

  prepareDelete(ids: readonly string[]): PresetChange | undefined {
    if (!ids.length) {
      return;
    }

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
