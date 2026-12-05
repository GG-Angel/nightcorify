import { useEffect, useRef, useState } from 'react';
import { initLimitedSettings } from '@/model/settings';
import { defaultMix, mixMode, type Mix, type Mode } from '@/model/state';
import type { EditMix } from '../hooks/use-player';
import { fullPresetConfig, limitedPresetConfig } from './config';
import { PresetLibrary } from './library';
import type { ExportPreset } from './types';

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
  const [loaded, setLoaded] = useState<Record<Mode, boolean>>();
  const [, refresh] = useState(0);
  const checkedModes = useRef(new Set<Mode>());
  const selectionVersions = useRef({ full: 0, limited: 0 });
  const library = mix.mode === mixMode.full ? full : limited;
  const id = mix.userPresetId;
  const view = mix.mode === mixMode.full ? full.view(mix.settings, id) : limited.view(mix.settings, id);
  const editedName = id === undefined ? undefined : library.find(id)?.name;
  const builtins = library.builtins().map(({ name, value }) => ({ name: capitalize(name), value }));
  const users = library.userOptions().map(({ name, value, duplicateNumber }) => ({ name, value, duplicateNumber }));
  const label = [...builtins, ...users].find(({ value }) => value === view.selectedValue) ?? {
    name: view.selectedValue === fullPresetConfig.initialOption ? 'Init' : 'Custom',
  };

  useEffect(() => {
    let active = true;
    void Promise.all([full.load(), limited.load()]).then(([full, limited]) => {
      if (active) setLoaded({ full, limited });
    });
    return () => {
      active = false;
    };
  }, [full, limited]);

  useEffect(() => {
    const mode = mix.mode;
    if (tabId === undefined || !loaded?.[mode] || checkedModes.current.has(mode)) return;
    if (readMix().mode !== mode || readMix().userPresetId !== id) return;
    checkedModes.current.add(mode);
    if (id === undefined || library.find(id)) return;
    editMix((current) => {
      if (current.mode !== mode || current.userPresetId !== id) return current;
      return current.mode === mixMode.full
        ? { ...current, settings: { ...defaultMix.settings }, userPresetId: undefined }
        : { ...current, settings: { ...initLimitedSettings }, userPresetId: undefined };
    });
  }, [editMix, id, library, loaded, mix.mode, readMix, tabId]);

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
    if (mode !== mix.mode || !loaded?.[mode]) return false;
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
    refresh((version) => version + 1);
    return true;
  }

  async function deletePreset() {
    const current = readMix();
    if (current.mode !== mix.mode || id === undefined || current.userPresetId !== id || !view.canDelete) return;
    if (!(await library.delete(id))) return;
    checkedModes.current.add(current.mode);
    refresh((version) => version + 1);
  }

  function exportRows(): ExportPreset[] {
    return [
      ...full.userOptions().map(({ value: _, ...preset }) => ({ ...preset, mode: mixMode.full })),
      ...limited.userOptions().map(({ value: _, ...preset }) => ({ ...preset, mode: mixMode.limited })),
    ];
  }

  return {
    ready: loaded !== undefined,
    canSaveAs: loaded?.[mix.mode] === true,
    builtins,
    users,
    view,
    label,
    editedName,
    choose,
    save,
    deletePreset,
    exportRows,
  };
}
