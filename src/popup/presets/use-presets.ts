import { useEffect, useLayoutEffect, useState } from 'react';
import { mixMode, type Mix } from '@/model/state';
import type { EditMix } from '../hooks/use-player';
import { fullPresetConfig, limitedPresetConfig } from './config';
import { PresetLibrary, userPresetNameOf } from './library';
import type { ExportPreset } from './types';

const capitalize = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
type PickAction = { value: string } | { step: number } | 'init';

function pick<T>(library: PresetLibrary<T>, current: T, action: PickAction) {
  if (action === 'init') return library.init();
  if ('step' in action) return library.pickNeighbor(library.view(current).selectedValue, action.step);
  return library.pick(action.value);
}

export function usePresets(mix: Mix, readMix: () => Mix, editMix: EditMix) {
  const [{ full, limited }] = useState(() => ({
    full: new PresetLibrary(fullPresetConfig),
    limited: new PresetLibrary(limitedPresetConfig),
  }));
  const [ready, setReady] = useState(false);
  const [, refresh] = useState(0);
  const library = mix.mode === mixMode.full ? full : limited;
  const view = mix.mode === mixMode.full ? full.view(mix.settings) : limited.view(mix.settings);
  const editedName = view.canDelete ? userPresetNameOf(view.selectedValue) : undefined;
  const builtins = library.builtins().map(({ name, value }) => ({ label: capitalize(name), value }));
  const users = library.userOptions().map(({ name, value }) => ({
    label: value === view.unsavedValue ? `${name} *` : name,
    value,
  }));
  const label =
    [...builtins, ...users].find(({ value }) => value === view.selectedValue)?.label ??
    (view.selectedValue === fullPresetConfig.initialOption ? 'Init' : 'Custom');

  useEffect(() => {
    let active = true;
    void Promise.all([full.load(), limited.load()]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, [full, limited]);

  useLayoutEffect(() => {
    library.rememberSelection(view.selectedValue);
  }, [library, mix.settings, view.selectedValue]);

  function choose(action: PickAction) {
    editMix((current) => {
      if (current.mode !== mix.mode) return current;
      const enabled = action === 'init' ? current.enabled : true;
      if (current.mode === mixMode.full) {
        const settings = pick(full, current.settings, action);
        return settings ? { ...current, enabled, settings } : current;
      }
      const settings = pick(limited, current.settings, action);
      return settings ? { ...current, enabled, settings } : current;
    });
  }

  async function save(name?: string) {
    const current = readMix();
    if (current.mode !== mix.mode) return false;
    if (name === undefined && (editedName === undefined || library.editedPresetName !== editedName)) return false;
    if (current.mode === mixMode.full) await full.save(current.settings, name);
    else await limited.save(current.settings, name);
    refresh((version) => version + 1);
    return true;
  }

  async function deletePreset() {
    if (readMix().mode !== mix.mode || editedName === undefined || library.editedPresetName !== editedName) return;
    await library.deleteEdited();
    refresh((version) => version + 1);
  }

  function exportRows(): ExportPreset[] {
    return [
      ...full.userOptions().map(({ name, settings }) => ({ name, settings, mode: mixMode.full })),
      ...limited.userOptions().map(({ name, settings }) => ({ name, settings, mode: mixMode.limited })),
    ];
  }

  return {
    ready,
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
