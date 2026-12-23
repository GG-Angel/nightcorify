// Preset storage validates stored data and writes changes by playback mode.

import { type Mode, mixMode, presetIdSchema } from '@nightcorify/formats/domain/player-state';
import { presetNameSchema } from '@nightcorify/formats/presets/preset-names';
import type { PresetSnapshot } from '@nightcorify/formats/presets/preset-types';
import { warn } from '@nightcorify/ui/lib/log';
import * as v from 'valibot';
import { readStorage, removeStorage, watchStorage, writeStorage } from '@/extension/browser-local-storage';

const loadFailureMessage = 'Could not load presets.';
const writeLock = 'nightcorify:presets';
const storageKeys = { [mixMode.full]: 'userPresetsFull', [mixMode.limited]: 'userPresetsLimited' };

export type PresetChange = () => Promise<{ items: Record<string, unknown>; publish: () => void } | undefined>;

export function watchPresets(modes: readonly Mode[], listener: () => void): () => void {
  return watchStorage(
    modes.map((mode) => storageKeys[mode]),
    listener,
  );
}

export async function loadPresetSnapshot<T>(
  mode: Mode,
  schema: v.GenericSchema<unknown, T>,
  publish: (presets: PresetSnapshot<T>) => void,
): Promise<boolean> {
  try {
    return await navigator.locks.request(writeLock, { mode: 'shared' }, async () => {
      const stored = await readPresets(storageKeys[mode], schema);
      if (stored === undefined) {
        return false;
      }

      publish(stored);
      return true;
    });
  } catch (error) {
    warn(loadFailureMessage, error);
    return false;
  }
}

export function preparePresetChange<T>(
  mode: Mode,
  schema: v.GenericSchema<unknown, T>,
  change: (current: PresetSnapshot<T>) => PresetSnapshot<T> | undefined,
  publish: (presets: PresetSnapshot<T>) => void,
): PresetChange {
  return async () => {
    const key = storageKeys[mode];
    const current = await readPresets(key, schema);
    if (current === undefined) {
      throw new Error('Could not load presets before saving changes.');
    }

    const next = change(current);
    if (!next) {
      return;
    }

    return { items: { [key]: { order: Object.keys(next), entries: next } }, publish: () => publish(next) };
  };
}

export function commitPresetChanges(...changes: Array<PresetChange | undefined>): Promise<boolean> {
  const pending = changes.filter((change) => change !== undefined);
  if (!pending.length) {
    return Promise.resolve(false);
  }

  return navigator.locks.request(writeLock, { mode: 'exclusive' }, async () => {
    const writes = (await Promise.all(pending.map((change) => change()))).filter((write) => write !== undefined);
    if (!writes.length) {
      return false;
    }

    await writeStorage(Object.assign({}, ...writes.map(({ items }) => items)));
    for (const { publish } of writes) {
      publish();
    }

    return true;
  });
}

export function resetPresets(): Promise<void> {
  return navigator.locks.request(writeLock, { mode: 'exclusive' }, async () => {
    await Promise.all(Object.values(storageKeys).map((key) => removeStorage(key)));
  });
}

async function readPresets<T>(key: string, schema: v.GenericSchema<unknown, T>) {
  let stored: unknown;
  try {
    stored = await readStorage(key);
  } catch (error) {
    warn(loadFailureMessage, error);
    return;
  }
  if (stored === undefined) {
    return {};
  }

  const entry = v.object({
    name: presetNameSchema,
    settings: schema,
  });
  const library = v.object({ order: v.array(presetIdSchema), entries: v.record(presetIdSchema, entry) });
  const parsed = v.safeParse(library, stored);
  if (!parsed.success) {
    warn(loadFailureMessage, parsed.issues);
    return;
  }
  const { order, entries } = parsed.output;
  const presets: PresetSnapshot<T> = {};
  for (const id of order) {
    const preset = entries[id];
    if (!preset || Object.hasOwn(presets, id)) {
      warn(loadFailureMessage, 'Invalid preset order.');
      return;
    }
    presets[id] = preset;
  }
  if (order.length !== Object.keys(entries).length) {
    warn(loadFailureMessage, 'Incomplete preset order.');
    return;
  }
  return presets;
}
