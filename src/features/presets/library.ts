import { warn } from '@/lib/log';
import type { PresetConfig } from './config';
import { numberDuplicateNames } from './names';
import { writeStorage } from '@/extension/local-storage';
import { encodePresets, loadPresets } from './storage';
import type { PresetName, SavedPreset } from './types';

const writeLock = 'nightcorify:presets';
const builtinOptionValue = (name: string) => `b:${name}`;
const userOptionValue = (id: string) => `m:${id}`;

type StoredPresets<T> = Record<string, SavedPreset<T>>;
type PresetChange = () => Promise<{ items: Record<string, unknown>; publish: () => void } | undefined>;

function findPreset<T>(presets: StoredPresets<T>, id: string) {
  return Object.hasOwn(presets, id) ? presets[id] : undefined;
}

export async function commitPresetChanges(...changes: Array<PresetChange | undefined>) {
  const pending = changes.filter((change) => change !== undefined);
  if (!pending.length) return false;
  return navigator.locks.request(writeLock, { mode: 'exclusive' }, async () => {
    const writes = (await Promise.all(pending.map((change) => change()))).filter((write) => write !== undefined);
    if (!writes.length) return false;
    await writeStorage(Object.assign({}, ...writes.map(({ items }) => items)));
    for (const { publish } of writes) publish();
    return true;
  });
}

type PresetOption<T> = SavedPreset<T> & PresetName & { value: string; id?: string };
type UserPresetOption<T> = PresetOption<T> & { id: string };

export type PresetView = {
  selectedValue: string;
  unsavedValue?: string;
  canDelete: boolean;
};

export class PresetLibrary<T> {
  private userPresets: StoredPresets<T> = {};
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
    try {
      return await navigator.locks.request(writeLock, { mode: 'shared' }, async () => {
        const stored = await loadPresets(this.config.storageKey, this.config.schema);
        if (stored === undefined) return false;
        this.replaceUserPresets(stored);
        return true;
      });
    } catch (error) {
      warn('Could not load presets.', error);
      return false;
    }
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

  private replaceUserPresets(presets: StoredPresets<T>) {
    this.savedOptions = numberDuplicateNames(
      Object.entries(presets).map(([id, preset]) => ({ ...preset, id, value: userOptionValue(id) })),
      ({ name }) => name,
    );
    this.userPresets = presets;
  }

  private prepare(change: (current: StoredPresets<T>) => StoredPresets<T> | undefined): PresetChange {
    return async () => {
      const { storageKey, schema } = this.config;
      const current = await loadPresets(storageKey, schema);
      if (current === undefined) throw new Error('Could not load presets before saving changes.');
      const next = change(current);
      if (!next) return;
      return { items: { [storageKey]: encodePresets(next) }, publish: () => this.replaceUserPresets(next) };
    };
  }
}
