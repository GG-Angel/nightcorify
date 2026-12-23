import { type EditMix, type Mix, type Mode, mixMode } from '@nightcorify/formats/domain/player-state';
import type { PresetName } from '@nightcorify/formats/presets/preset-types';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { PresetLibrary, type PresetView } from '../preset-library';
import { fullPresetConfig, limitedPresetConfig } from '../preset-library-config';
import { watchPresets } from '../preset-storage';

const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
type PickAction = { value: string } | { step: number } | 'init';
export type PresetChoice = PresetName & { value: string };

export interface PresetPickerState {
  ready: boolean;
  canSaveAs: boolean;
  builtins: readonly PresetChoice[];
  users: readonly PresetChoice[];
  view: PresetView;
  label: PresetName;
  editedName: string | undefined;
  choose: (action: PickAction) => void;
  save: (name?: string) => Promise<boolean>;
  deletePreset: () => Promise<boolean>;
}

function watchLibrary(mode: Mode, load: () => Promise<boolean>, onLoad: (mode: Mode, success: boolean) => void) {
  function refreshLibrary() {
    void load().then((success) => onLoad(mode, success));
  }
  const unwatch = watchPresets([mode], refreshLibrary);
  refreshLibrary();
  return unwatch;
}

function pick<T>(
  library: PresetLibrary<T>,
  settings: T,
  id: string | undefined,
  action: PickAction,
): { settings: T; userPresetId: string | undefined } | undefined {
  if (action === 'init') {
    return { settings: library.init(), userPresetId: undefined };
  }

  const option =
    'step' in action
      ? library.pickNeighbor(library.view(settings, id).selectedValue, action.step)
      : library.pick(action.value);
  return option && { settings: { ...option.settings }, userPresetId: option.id };
}

export function usePresetPicker(
  mix: Mix,
  tabId: number | undefined,
  readMix: () => Mix,
  editMix: EditMix,
): PresetPickerState {
  const [{ full, limited }] = useState(() => ({
    full: new PresetLibrary(fullPresetConfig),
    limited: new PresetLibrary(limitedPresetConfig),
  }));
  const [loaded, setLoaded] = useState<Partial<Record<Mode, boolean>>>({});
  const [, refresh] = useReducer((version: number) => version + 1, 0);
  const selectionVersions = useRef({ full: 0, limited: 0 });
  const library = mix.mode === mixMode.full ? full : limited;
  const loadedForMode = loaded[mix.mode];
  const id = mix.userPresetId;
  const missingPreset = id !== undefined && !library.has(id);
  const view = mix.mode === mixMode.full ? full.view(mix.settings, id) : limited.view(mix.settings, id);
  const editedName = id === undefined ? undefined : library.find(id)?.name;
  const builtins = useMemo(
    () => library.builtins().map(({ name, value }) => ({ name: capitalize(name), value })),
    [library],
  );
  const users = library.userOptions();
  const { canDelete, selectedValue } = view;
  const label = useMemo(
    () =>
      (canDelete ? users : builtins).find(({ value }) => value === selectedValue) ?? {
        name: selectedValue === fullPresetConfig.initialOption ? 'Init' : 'Custom',
      },
    [builtins, canDelete, selectedValue, users],
  );

  useEffect(() => {
    let active = true;
    function showLoaded(mode: Mode, success: boolean) {
      if (active) {
        setLoaded((current) => ({ ...current, [mode]: success }));
      }
    }
    const unwatchFull = watchLibrary(mixMode.full, () => full.load(), showLoaded);
    const unwatchLimited = watchLibrary(mixMode.limited, () => limited.load(), showLoaded);
    return () => {
      active = false;
      unwatchFull();
      unwatchLimited();
    };
  }, [full, limited]);

  useEffect(() => {
    if (tabId === undefined || !loadedForMode || !missingPreset) {
      return;
    }

    const mode = mix.mode;
    editMix((current) =>
      current.mode === mode && current.userPresetId === id ? { ...current, userPresetId: undefined } : current,
    );
  }, [editMix, id, loadedForMode, missingPreset, mix.mode, tabId]);

  function pickMix(current: Mix, action: PickAction): Mix | undefined {
    const enabled = action === 'init' ? current.enabled : true;
    if (current.mode === mixMode.full) {
      const next = pick(full, current.settings, current.userPresetId, action);
      return next ? { ...current, ...next, enabled } : undefined;
    }
    const next = pick(limited, current.settings, current.userPresetId, action);
    return next ? { ...current, ...next, enabled } : undefined;
  }

  function choose(action: PickAction) {
    editMix((current) => {
      if (current.mode !== mix.mode) {
        return current;
      }

      const next = pickMix(current, action);
      if (!next) {
        return current;
      }

      selectionVersions.current[current.mode]++;
      return next;
    });
  }

  async function overwrite(current: Mix) {
    if (id === undefined || current.userPresetId !== id || !view.canDelete) {
      return false;
    }

    return current.mode === mixMode.full
      ? await full.save(id, current.settings)
      : await limited.save(id, current.settings);
  }

  async function saveAsNew(current: Mix, name: string) {
    const mode = current.mode;
    const version = ++selectionVersions.current[mode];
    const savedId =
      current.mode === mixMode.full
        ? await full.saveAs(current.settings, name)
        : await limited.saveAs(current.settings, name);
    editMix((latest) =>
      latest.mode === mode &&
      latest.userPresetId === current.userPresetId &&
      selectionVersions.current[mode] === version
        ? { ...latest, userPresetId: savedId }
        : latest,
    );
    return true;
  }

  async function save(name?: string) {
    const current = readMix();
    if (current.mode !== mix.mode || !loadedForMode) {
      return false;
    }

    const saved = name === undefined ? await overwrite(current) : await saveAsNew(current, name);
    if (!saved) {
      return false;
    }

    refresh();
    return true;
  }

  async function deletePreset() {
    const current = readMix();
    if (current.mode !== mix.mode || id === undefined || current.userPresetId !== id || !view.canDelete) {
      return false;
    }

    if (!(await library.delete(id))) {
      return false;
    }

    refresh();
    return true;
  }

  return {
    ready: loadedForMode !== undefined,
    canSaveAs: loadedForMode === true,
    builtins,
    users,
    view,
    label,
    editedName,
    choose,
    save,
    deletePreset,
  };
}
