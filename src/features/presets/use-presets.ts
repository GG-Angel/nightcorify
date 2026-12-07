import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { mixMode, type EditMix, type Mix, type Mode } from '@/domain/state';
import { watchStorage } from '@/extension/storage-changes';
import { fullPresetConfig, limitedPresetConfig } from './config';
import { PresetLibrary } from './library';

const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
type PickAction = { value: string } | { step: number } | 'init';

function pick<T>(library: PresetLibrary<T>, settings: T, id: string | undefined, action: PickAction) {
  if (action === 'init') return { settings: library.init(), userPresetId: undefined };
  const option =
    'step' in action
      ? library.pickNeighbor(library.view(settings, id).selectedValue, action.step)
      : library.pick(action.value);
  if (option) return { settings: { ...option.settings }, userPresetId: option.id };
}

export function usePresets(mix: Mix, tabId: number | undefined, readMix: () => Mix, editMix: EditMix) {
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
    function subscribe(mode: Mode, key: string, load: () => Promise<boolean>) {
      function refreshLibrary() {
        void load().then((success) => {
          if (active) setLoaded((current) => ({ ...current, [mode]: success }));
        });
      }
      const unwatch = watchStorage([key], refreshLibrary);
      refreshLibrary();
      return unwatch;
    }
    const unwatchFull = subscribe(mixMode.full, fullPresetConfig.storageKey, () => full.load());
    const unwatchLimited = subscribe(mixMode.limited, limitedPresetConfig.storageKey, () => limited.load());
    return () => {
      active = false;
      unwatchFull();
      unwatchLimited();
    };
  }, [full, limited]);

  useEffect(() => {
    if (tabId === undefined || !loadedForMode || !missingPreset) return;
    const mode = mix.mode;
    editMix((current) =>
      current.mode === mode && current.userPresetId === id ? { ...current, userPresetId: undefined } : current,
    );
  }, [editMix, id, loadedForMode, missingPreset, mix.mode, tabId]);

  function choose(action: PickAction) {
    editMix((current) => {
      if (current.mode !== mix.mode) return current;
      const enabled = action === 'init' ? current.enabled : true;
      if (current.mode === mixMode.full) {
        const next = pick(full, current.settings, current.userPresetId, action);
        if (!next) return current;
        selectionVersions.current.full++;
        return { ...current, ...next, enabled };
      }
      const next = pick(limited, current.settings, current.userPresetId, action);
      if (!next) return current;
      selectionVersions.current.limited++;
      return { ...current, ...next, enabled };
    });
  }

  async function save(name?: string) {
    const current = readMix();
    const mode = current.mode;
    if (mode !== mix.mode || !loadedForMode) return false;
    if (name !== undefined) {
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
    } else {
      if (id === undefined || current.userPresetId !== id || !view.canDelete) return false;
      const saved =
        current.mode === mixMode.full
          ? await full.save(id, current.settings)
          : await limited.save(id, current.settings);
      if (!saved) return false;
    }
    refresh();
    return true;
  }

  async function deletePreset() {
    const current = readMix();
    if (current.mode !== mix.mode || id === undefined || current.userPresetId !== id || !view.canDelete) return false;
    if (!(await library.delete(id))) return false;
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
