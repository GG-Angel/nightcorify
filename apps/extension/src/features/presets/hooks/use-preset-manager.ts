import type { LimitedSettings, Settings } from '@nightcorify/formats/domain/mix-settings';
import { type Mode, mixMode } from '@nightcorify/formats/domain/player-state';
import type { ManagedPreset, PresetFileEntry } from '@nightcorify/formats/presets/preset-types';
import { useEffect, useState } from 'react';
import { PresetLibrary } from '../preset-library';
import { fullPresetConfig, limitedPresetConfig } from '../preset-library-config';
import { commitPresetChanges, resetPresets, watchPresets } from '../preset-storage';

const presetKey = (mode: Mode, id: string) => `${mode}:${id}`;

function listPresets(full: PresetLibrary<Settings>, limited: PresetLibrary<LimitedSettings>): ManagedPreset[] {
  return [
    ...full.userOptions().map(({ id, name, duplicateNumber, settings }) => ({
      mode: mixMode.full,
      key: presetKey(mixMode.full, id),
      id,
      name,
      duplicateNumber,
      settings,
    })),
    ...limited.userOptions().map(({ id, name, duplicateNumber, settings }) => ({
      mode: mixMode.limited,
      key: presetKey(mixMode.limited, id),
      id,
      name,
      duplicateNumber,
      settings,
    })),
  ];
}

const idsIn = (presets: readonly ManagedPreset[], mode: Mode) =>
  presets.flatMap((preset) => (preset.mode === mode ? [preset.id] : []));

export interface PresetManagerState {
  loaded: boolean | undefined;
  presets: readonly ManagedPreset[];
  rename: (preset: ManagedPreset, name: string) => Promise<boolean>;
  remove: (selection: readonly ManagedPreset[]) => Promise<boolean>;
  add: (entries: readonly PresetFileEntry[]) => Promise<string[]>;
  reset: () => Promise<void>;
}

export function usePresetManager(): PresetManagerState {
  const [{ full, limited }] = useState(() => ({
    full: new PresetLibrary(fullPresetConfig),
    limited: new PresetLibrary(limitedPresetConfig),
  }));
  const [loaded, setLoaded] = useState<boolean>();
  const [presets, setPresets] = useState<readonly ManagedPreset[]>([]);

  useEffect(() => {
    let active = true;
    function load() {
      void Promise.all([full.load(), limited.load()]).then((results) => {
        if (!active) {
          return;
        }

        setLoaded(results.every(Boolean));
        setPresets(listPresets(full, limited));
      });
    }
    load();
    const unwatch = watchPresets([mixMode.full, mixMode.limited], load);
    return () => {
      active = false;
      unwatch();
    };
  }, [full, limited]);

  async function update<R>(task: Promise<R>) {
    try {
      return await task;
    } finally {
      setPresets(listPresets(full, limited));
    }
  }

  function rename(preset: ManagedPreset, name: string) {
    return update((preset.mode === mixMode.full ? full : limited).rename(preset.id, name));
  }

  function remove(selection: readonly ManagedPreset[]) {
    return update(
      commitPresetChanges(
        full.prepareDelete(idsIn(selection, mixMode.full)),
        limited.prepareDelete(idsIn(selection, mixMode.limited)),
      ),
    );
  }

  async function add(entries: readonly PresetFileEntry[]) {
    const fullBatch = full.prepareAdd(entries.filter((entry) => entry.mode === mixMode.full));
    const limitedBatch = limited.prepareAdd(entries.filter((entry) => entry.mode === mixMode.limited));
    await update(commitPresetChanges(fullBatch.change, limitedBatch.change));
    return [
      ...fullBatch.ids.map((id) => presetKey(mixMode.full, id)),
      ...limitedBatch.ids.map((id) => presetKey(mixMode.limited, id)),
    ];
  }

  return { loaded, presets, rename, remove, add, reset: resetPresets };
}
